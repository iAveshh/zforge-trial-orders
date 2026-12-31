# env: DEFAULT_BRANCH too. gh is the git credential helper for the AGENT's own git calls; nothing is written to .git/config.
# Trusted gh calls use a fresh config dir (auth comes from GH_TOKEN), renewed after every agent run.
export GH_CONFIG_DIR="$(mktemp -d "$RUNNER_TEMP/gh.XXXXXX")"
# Never let gh resolve the repository through the agent-writable workspace git config.
export GH_REPO="$GITHUB_REPOSITORY"
gh auth setup-git
ID="$ZFORGE_CHANGE_ID"
PR="${ZFORGE_PR:-}"
# The road of a small ticket comes from the facts alone (compute_facts), never from a value set outside.
export ZFORGE_ROAD=normal
COMMENTED=""
# This run on GitHub, for the stop texts.
RUN_URL="${GITHUB_SERVER_URL:-}/${GITHUB_REPOSITORY:-}/actions/runs/${GITHUB_RUN_ID:-}"
# $1 with the zforge line before its first visible text, after the lines that are only hidden comments (signed() of
# the CLI, the same bytes). The text is only cut and printed, never read as a command.
sign() {
  local head="" rest="$1" line
  while [[ "$rest" == '<!--'* ]]; do
    line="${rest%%$'\n'*}"
    line="${line%$'\r'}"
    [[ "$line" == *'-->' && "${line%%-->*}-->" == "$line" ]] || break
    line="${rest%%$'\n'*}"
    head+="$line"$'\n'
    if [[ "$rest" == *$'\n'* ]]; then rest="${rest#*$'\n'}"; else rest=""; fi
  done
  printf '%s%s' "$head" '<img width=16 alt=logo src=https://raw.githubusercontent.com/iAveshh/zenith-forge/aa61f6b5992bb7e13f5fe050567738d87adcada2/docs/images/zforge-logo.png> **zforge**'
  [ -z "$rest" ] || printf '\n\n%s' "$rest"
}
# Posts $1 on the pull request; before it exists, on the ticket issue (change id issue-<n>) with a marker, so the reason a
# run stopped is not only in the log. The same trusted text either way. comment() and the fallback below use it.
post_why() {
  if [ -n "${PR:-}" ]; then gh pr comment "$PR" --body "$(sign "$1")"
  elif [ -n "${ISSUE:-}" ]; then gh issue comment "$ISSUE" --body "$(sign "<!-- zforge:stopped -->
$1")"; fi
}
LOCKED=""
REWIND_PENDING=""
on_exit() {
  local rc=$?
  trap - EXIT
  # An exit between the chmod lock and the end of guard_after must not leave the protected paths read-only (no-op when
  # nothing is locked). Best effort: it never changes the exit code.
  if [ -n "${LOCKED:-}" ]; then chmod_protected u+w > /dev/null 2>&1 || true; fi
  # Evidence hidden while untrusted code ran (EV_HOLD): put it back, best effort.
  if [ -n "${EV_HOLD:-}" ]; then ( unhide_evidence ) > /dev/null 2>&1 || true; fi
  # An agent run whose evidence was never persisted must not leave its pushes on the remote (they carry no trusted
  # trailer, so a backdated spec/plan commit would look old): rewind the own branch (no-op unless a run is pending).
  if [ -n "${REWIND_PENDING:-}" ] && [ "$rc" -ne 0 ]; then
    REWIND_PENDING=""
    # In a subshell: a fail-closed exit inside (e.g. a replaced tool) cannot end the trap early.
    if ( rewind ) > /dev/null 2>&1; then
      echo "::error::the run failed before its evidence was persisted; the branch was rewound"
    else
      echo "::error::REWIND FAILED"
      ( revoke_approvals; revoke_comment "the run failed before its records were saved, and putting the branch back FAILED" "" "Nothing was forced." ) > /dev/null 2>&1 || true
    fi
  fi
  if [ "$rc" -ne 0 ] && [ -z "$COMMENTED" ]; then
    post_why "**zforge stopped: the run failed.**

> [!WARNING]
> **What to do:** open the [run log]($RUN_URL) to see why, then try again.

To try again, comment \`/zforge\` on the pull request. Before there is one, remove the label \`zforge\` from the issue and add it again." > /dev/null 2>&1 || true
  fi
  exit "$rc"
}
trap on_exit EXIT
RF_VARS=(GITHUB_ENV GITHUB_PATH GITHUB_OUTPUT GITHUB_STEP_SUMMARY)
declare -A RF_SNAP=()
rf_snap() {
  local v p
  for v in "${RF_VARS[@]}"; do
    p="${!v:-}"
    if [ -n "$p" ] && [ -f "$p" ] && [ ! -L "$p" ]; then RF_SNAP[$v]="$(cat -- "$p"; echo x)"; else RF_SNAP[$v]="x"; fi
  done
}
rf_restore() {
  local v p was changed=0
  for v in "${RF_VARS[@]}"; do
    p="${!v:-}"
    [ -n "$p" ] || continue
    was="${RF_SNAP[$v]-x}"
    if [ -L "$p" ] || { [ -e "$p" ] && [ ! -f "$p" ]; }; then changed=1
    elif [ "$v" != GITHUB_STEP_SUMMARY ] && [ "$(cat -- "$p" 2> /dev/null; echo x)" != "$was" ]; then changed=1; fi
    rm -f -- "$p"
    printf '%s' "${was%x}" > "$p"
  done
  if [ "$changed" -ne 0 ]; then echo "::warning::untrusted code wrote to the runner command files; they were restored"; fi
  return "$changed"
}
GITDIR="$(git rev-parse --absolute-git-dir)"
GITDIR="$(cd "$GITDIR" && pwd -P)"
WORKTREE="$(pwd -P)"
tgit() {
  GIT_DIR="$GITDIR" GIT_COMMON_DIR="$GITDIR" GIT_WORK_TREE="$WORKTREE" XDG_CONFIG_HOME=/nonexistent \
    GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_NO_REPLACE_OBJECTS=1 \
    git -c core.fsmonitor=false -c core.hooksPath=/dev/null -c core.sshCommand=false -c core.pager=cat \
    -c core.editor=true -c core.fileMode=true -c core.symlinks=true -c core.attributesFile=/dev/null -c diff.external= \
    -c credential.helper= -c 'credential.helper=!"$ZFORGE_GH" auth git-credential' -c protocol.ext.allow=never -c fetch.recurseSubmodules=false "$@"
}
# Runs a git command that only READS the remote ("$@"), and again when it failed on the network: one lost connection must
# not cost a finished build. At most three tries, and no new one after 320 seconds (a connect that hangs takes 300; an
# ls-remote is given 60). Once every try failed, later reads of the job get one try, so an outage does not use up the
# job's time before it can stop properly. What was read is checked as before; a read that stays failed is a failure.
net_try() {
  local n rc out err limit="" t0=$SECONDS down="$RUNNER_TEMP/net-down"
  tool_ok GIT
  tool_ok GH
  case " $* " in *" ls-remote "*) limit=60 ;; esac
  err="$(mktemp "$RUNNER_TEMP/net.XXXXXX")" || return 1
  for n in 1 2 3; do
    rc=0
    out="$(NET_LIMIT="$limit" "$@" 2> "$err")" || rc=$?
    if [ "$rc" -eq 0 ]; then
      rm -rf -- "$down" 2> /dev/null || true
      break
    fi
    if [ "$rc" -ne 124 ] && [ "$rc" -ne 137 ] && { grep -qE 'returned error: 4[0-9][0-9]' "$err" \
      || ! grep -qE 'unable to access|Could not resolve|timed out|Connection (reset|refused)|early EOF|RPC failed|unexpected disconnect|shallow file has changed since we read it' "$err"; }; then break; fi
    if [ "$n" -eq 3 ] || [ -e "$down" ] || [ $((SECONDS - t0)) -gt 320 ]; then
      touch -- "$down" 2> /dev/null || true
      echo "::warning::could not reach GitHub (try $n, the last)" >&2
      break
    fi
    cat -- "$err" >&2
    echo "::warning::could not reach GitHub (try $n); trying again" >&2
    sleep "$((n * 5))"
  done
  cat -- "$err" >&2
  rm -f -- "$err"
  [ -z "$out" ] || printf '%s\n' "$out"
  return "$rc"
}
fgit_once() {
  # The network limit on: diff-files never runs git inside a nested repository (submodules are not supported then).
  if [ "${1:-}" = diff-files ] && [ "${ZFORGE_NET:-}" = on ]; then shift; set -- diff-files --ignore-submodules=all "$@"; fi
  GIT_DIR="$FR" GIT_COMMON_DIR="$FR" XDG_CONFIG_HOME=/nonexistent \
    GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_ATTR_NOSYSTEM=1 GIT_NO_REPLACE_OBJECTS=1 \
    git -c core.fsmonitor=false -c core.hooksPath=/dev/null -c core.sshCommand=false -c core.pager=cat \
    -c core.editor=true -c core.attributesFile=/dev/null -c diff.external= \
    -c credential.helper= -c 'credential.helper=!"$ZFORGE_GH" auth git-credential' -c protocol.ext.allow=never -c fetch.recurseSubmodules=false \
    -c gc.auto=0 -c maintenance.auto=false "$@"
}
# A read of the remote goes through net_try; everything else, a push above all, runs once.
fgit() {
  case "${1:-}" in fetch | ls-remote) net_try fgit_once "$@" ;; *) fgit_once "$@" ;; esac
}
# Untrusted code runs as the same user and can rewrite the copy: both files must match TSUM at this check (a process
# still running could swap them afterwards: the documented same-user limit). Every start of the copy checks here.
trusted_ok() {
  if [ -z "$TSUM" ] || ! sha256sum -c <<< "$TSUM" &> /dev/null; then
    echo "::error::the trusted copy of the zforge CLI or its config changed after it was made; the command was not run" >&2
    return 1
  fi
}
tcli() {
  # No trusted copy (extract_trusted failed): nothing runs.
  [ -n "$TDIR" ] || return 1
  trusted_ok || return 1
  GIT_DIR="$GITDIR" GIT_COMMON_DIR="$GITDIR" GIT_WORK_TREE="$WORKTREE" XDG_CONFIG_HOME=/nonexistent \
    GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_NO_REPLACE_OBJECTS=1 \
    GIT_CONFIG_COUNT=7 GIT_CONFIG_KEY_0=core.fsmonitor GIT_CONFIG_VALUE_0=false \
    GIT_CONFIG_KEY_1=core.hooksPath GIT_CONFIG_VALUE_1=/dev/null \
    GIT_CONFIG_KEY_2=core.attributesFile GIT_CONFIG_VALUE_2=/dev/null \
    GIT_CONFIG_KEY_3=core.sshCommand GIT_CONFIG_VALUE_3=false \
    GIT_CONFIG_KEY_4=core.pager GIT_CONFIG_VALUE_4=cat \
    GIT_CONFIG_KEY_5=diff.external GIT_CONFIG_VALUE_5= \
    GIT_CONFIG_KEY_6=protocol.ext.allow GIT_CONFIG_VALUE_6=never \
    node "$TDIR/zforge-trusted.mjs" "$@"
}
# A build or ai-fix run ($1) stopped at the time or step limit: the builder's commits that are not on zforge/<id>, and its
# uncommitted files (untracked ones too, ignored ones not), go on the pushed tip before the persist reads the branch, so
# its checks cover them. Plain plumbing in the fresh repo: no hook, filter or config of the workspace runs. Nothing
# counts as built or verified. SAVED_NOTE is what the failure comment says about it.
SAVED_NOTE=""
not_saved() {
  FIX_LOST=1
  SAVED_NOTE=" The unfinished work was not saved to \`zforge/$ID\`: $1."
}
without_own_folders() {
  local p tree
  export GIT_INDEX_FILE="$1"
  fgit read-tree "$2" || return 1
  for p in zforge-evidence zforge-work; do
    fgit ls-files -z -- "$p" | fgit update-index --force-remove -z --stdin || return 1
    if fgit rev-parse -q --verify "$3:$p" > /dev/null; then fgit read-tree --prefix="$p/" "$3:$p" || return 1; fi
  done
  tree="$(fgit write-tree)" || return 1
  # Nothing but those folders differs: print nothing.
  [ "$tree" != "$(fgit rev-parse "$3^{tree}")" ] || return 0
  printf 'zforge: unfinished work of a stopped %s run\n' "$4" | GIT_AUTHOR_NAME=zforge-bot GIT_AUTHOR_EMAIL=zforge-bot@zforge.invalid \
    GIT_COMMITTER_NAME=zforge-bot GIT_COMMITTER_EMAIL=zforge-bot@zforge.invalid fgit commit-tree "$tree" -p "$3"
}
keep_unfinished() {
  local head tip new d f v n=0 bytes=0 capped=""
  SAVED_NOTE=""
  LEFT_OUT=""
  head="$(tgit rev-parse -q --verify 'HEAD^{commit}' 2> /dev/null)" || { not_saved "its commits could not be read"; return 0; }
  fresh_repo
  d="$(mktemp -d "$RUNNER_TEMP/wip.XXXXXX")" || { not_saved "no temporary folder"; return 0; }
  if ! tip="$(own_sha)" || [ -z "$tip" ] || ! fgit fetch -q --no-tags "$ORIGIN_URL" "$tip" 2> /dev/null || ! fgit fetch -q --no-tags "$GITDIR" "$head" 2> /dev/null; then
    not_saved "the branch or the run's commits could not be read"
    return 0
  fi
  if [ -e "$GITDIR/MERGE_HEAD" ] || [ -e "$GITDIR/CHERRY_PICK_HEAD" ] || [ -e "$GITDIR/REVERT_HEAD" ] || [ -e "$GITDIR/rebase-merge" ] || [ -e "$GITDIR/rebase-apply" ] \
    || [ -n "$(tgit ls-files -u 2> /dev/null || echo unread)" ]; then
    not_saved "a merge or a rebase was not finished"
    return 0
  fi
  if ! GIT_INDEX_FILE="$d/index" fgit read-tree "$head" \
    || ! { GIT_INDEX_FILE="$d/index" GIT_WORK_TREE="$WORKTREE" fgit update-index -q --refresh > /dev/null || true; } \
    || ! GIT_INDEX_FILE="$d/index" GIT_WORK_TREE="$WORKTREE" fgit ls-files -z -m -d -o --exclude-standard -- . ':(exclude)zforge-evidence' ':(exclude)zforge-work' > "$d/found" \
    || ! GIT_INDEX_FILE="$d/index" fgit ls-files -z > "$d/known"; then
    not_saved "the work tree could not be read"
    return 0
  fi
  # A repository inside this one is listed with a / at its end, which update-index passes over.
  while IFS= read -r -d '' f; do
    # The agent never added these itself: a file that usually holds a credential is not published for it.
    case "${f##*/}" in .env.example | .env.sample | .env.template) ;; .env | .env.* | *.pem | *.key | *.p12 | *.pfx | id_rsa* | id_ed25519* | .npmrc | .netrc)
      if ! grep -zqxF -e "$f" "$d/known"; then
        echo "::notice::an untracked file that can hold a credential was not saved" >&2
        LEFT_OUT="$LEFT_OUT${LEFT_OUT:+, }${f//[^A-Za-z0-9._\/-]/?}"
        continue
      fi ;;
    esac
    printf '%s\0' "$f"
    n=$((n + 1))
    if [ -f "$f" ] && [ ! -L "$f" ]; then bytes=$((bytes + $(stat -c %s -- "$f"))); fi
  done < <(LC_ALL=C sort -zu "$d/found") > "$d/list"
  [ -z "$LEFT_OUT" ] || LEFT_OUT=" Left out, as such a file can hold a credential: \`${LEFT_OUT:0:500}\`."
  if [ "$n" -gt 300 ] || [ "$bytes" -gt 20971520 ]; then capped=1; fi
  new="$head"
  if [ -z "$capped" ] && [ "$n" -gt 0 ]; then
    if ! GIT_INDEX_FILE="$d/index" GIT_WORK_TREE="$WORKTREE" fgit update-index --add --remove -z --stdin < "$d/list" || ! f="$(GIT_INDEX_FILE="$d/index" fgit write-tree)"; then
      not_saved "the uncommitted files could not be read"
      return 0
    fi
    if [ "$f" != "$(fgit rev-parse "$head^{tree}")" ] && ! new="$(printf 'zforge: unfinished work of a stopped %s run\n' "$1" | GIT_AUTHOR_NAME=zforge-bot GIT_AUTHOR_EMAIL=zforge-bot@zforge.invalid \
      GIT_COMMITTER_NAME=zforge-bot GIT_COMMITTER_EMAIL=zforge-bot@zforge.invalid fgit commit-tree "$f" -p "$head")"; then
      not_saved "the commit could not be made"
      return 0
    fi
  fi
  # Nothing of the run's own that the branch lacks.
  if [ "$new" = "$tip" ] || fgit merge-base --is-ancestor "$new" "$tip"; then
    [ -z "$capped" ] || not_saved "the uncommitted files are more than 300 files or 20 MiB"
    return 0
  fi
  if ! fgit merge-base --is-ancestor "$tip" "$new"; then
    not_saved "the branch moved during the run"
    return 0
  fi
  # Every commit that would be pushed, not only the last tree.
  if ! fgit log -m --format= --name-only "$tip..$new" -- "${PROTECTED[@]}" > "$d/touched" \
    || ! fgit log -m --format= --name-only "$tip..$new" -- zforge-work zforge-evidence > "$d/own" \
    || ! fgit log -m --format= --raw "$tip..$new" > "$d/raw" || ! fgit log -m -p --text --no-ext-diff --no-textconv --format=%B "$tip..$new" > "$d/patch"; then
    not_saved "its commits could not be checked"
  elif [ -s "$d/touched" ]; then
    not_saved "it changes protected files"
  elif grep -qE '^:[0-7]{6} 160000 ' "$d/raw"; then
    not_saved "it adds a submodule"
  elif grep -qE '^\+(<<<<<<<|>>>>>>>)( |$)' "$d/patch"; then
    not_saved "it holds a conflict marker"
  else
    for v in GH_TOKEN GITHUB_TOKEN "${ZFORGE_CREDENTIAL_ENV:-}"; do
      [ -n "$v" ] && [ -n "${!v:-}" ] || continue
      if grep -qF -e "${!v}" "$d/patch"; then not_saved "it holds a secret of the job"; return 0; fi
    done
    # A commit of the run touched zforge's own folders: what the run says there is never published. One commit on the
    # tip holds the rest, with those folders as the tip has them.
    if [ -s "$d/own" ]; then
      if ! new="$(without_own_folders "$d/index" "$new" "$tip" "$1")"; then
        not_saved "the commit could not be made without zforge's own folders"
        return 0
      fi
      [ -n "$new" ] || return 0
    fi
    if ! fgit push -q "--force-with-lease=refs/heads/zforge/$ID:$tip" "$ORIGIN_URL" "$new:refs/heads/zforge/$ID"; then
      not_saved "the push was refused"
      return 0
    fi
    v="commit ${new:0:10}"
    if [ "$1" = build ]; then SAVED_NOTE=" The unfinished work is on \`zforge/$ID\` ($v). It is not counted as built: the next build run goes on from it."
    else SAVED_NOTE=" The unfinished fix is on \`zforge/$ID\` ($v). It is not verified or reviewed."; fi
    [ ! -s "$d/own" ] || SAVED_NOTE="$SAVED_NOTE Its commits were saved as one, without what they changed in \`zforge-evidence/\` and \`zforge-work/\`."
    [ -z "$capped" ] || SAVED_NOTE="$SAVED_NOTE Only its commits: the uncommitted files are more than 300 files or 20 MiB."
  fi
}
# A person's /zforge fix stopped at a limit is not handled when its work is on the branch (or it was given back before:
# its points are still open). It is given back as an unanswered one is, with the same trailer and cap. Sets FIX_TOLD
# (no second comment), FIX_TODO (what the person does) and the end of SAVED_NOTE.
fix_stopped() {
  FIX_TOLD=1
  if [ "$CMD_GIVEN" -ge 2 ]; then
    SAVED_NOTE="$SAVED_NOTE This was the third try, so the \`/zforge fix\` is used up and its points can still be open."
    FIX_TODO="comment \`/zforge\` to go on without running it again, or write a new \`/zforge fix\`."
  elif give_back "stopped fix" "Zforge-Fix-Unanswered: command ${CMD#* }"; then FIX_TODO="comment \`/zforge\` to run the \`/zforge fix\` again with all its points, from the work on the branch."
  else
    SAVED_NOTE="$SAVED_NOTE The command could not be given back."
    FIX_TODO="write \`/zforge fix\` again."
  fi
}
FIX_LOST=""
replay_on() {
  local c new="$2" parent="$1"
  while IFS= read -r c; do
    [ "$(fgit rev-list --parents -n 1 "$c")" = "$c $parent" ] || return 1
    new="$(fgit cat-file commit "$c" | sed '1,/^$/d' \
      | GIT_AUTHOR_NAME="$(fgit log -1 --format=%an "$c")" GIT_AUTHOR_EMAIL="$(fgit log -1 --format=%ae "$c")" GIT_AUTHOR_DATE="$(fgit log -1 --format=%aI "$c")" \
      GIT_COMMITTER_NAME="$(fgit log -1 --format=%cn "$c")" GIT_COMMITTER_EMAIL="$(fgit log -1 --format=%ce "$c")" fgit commit-tree "$c^{tree}" -p "$new")" || return 1
    parent="$c"
  done < <(fgit rev-list --reverse --topo-order "$1..$3")
  [ "$new" != "$2" ] || return 1
  printf '%s' "$new"
}
keep_unpushed() {
  local head tip="" fork new
  head="$(tgit rev-parse -q --verify 'HEAD^{commit}' 2> /dev/null)" || return 0
  [ "$head" != "$PRE_HEAD" ] || return 0
  fresh_repo
  if tip="$(own_sha)" && fgit fetch -q --no-tags "$ORIGIN_URL" "$tip" 2> /dev/null && fgit fetch -q --no-tags "$GITDIR" "$head" 2> /dev/null; then
    if fgit merge-base --is-ancestor "$head" "$tip"; then return 0; fi
    fork="$(fgit merge-base "$head" "$tip" || true)"
    if [ "$1" -eq 0 ] && [ -n "$fork" ] && [ "$fork" != "$tip" ] && fgit merge-base --is-ancestor "$PRE_REMOTE_TIP" "$fork" \
      && [ "$(fgit rev-parse "$fork^{tree}")" = "$(fgit rev-parse "$tip^{tree}")" ] && new="$(replay_on "$fork" "$tip" "$head")" \
      && fgit diff --quiet "$tip" "$new" -- "${PROTECTED[@]}" zforge-work \
      && fgit push -q --force-with-lease="refs/heads/zforge/$ID:$tip" "$ORIGIN_URL" "$new:refs/heads/zforge/$ID"; then
      echo "::notice::an empty commit was pushed during the fix run; the fix was put on top of it"
      # post_why, not comment: this is no reason for a stop, so a later failure still gets its own comment.
      post_why "**Your fix is on \`zforge/$ID\`, on top of an empty commit.**

A commit that changed no file was pushed during the fix run, and zforge put the fix on top of it. An earlier comment here that says it was not pushed is out of date." || echo "::warning::could not post the comment"
      return 0
    fi
  fi
  FIX_LOST=1
  comment "**The fix was not kept.**

> [!IMPORTANT]
> If you still want it, comment \`/zforge fix\`.

The fix run made commits that are not on \`zforge/$ID\`, so they were not kept. Its push was refused or did not happen, for example because someone pushed while it ran."
}
REC_HOLD=""
records_save() {
  local n
  REC_HOLD="$(mktemp -d "$RUNNER_TEMP/rechold.XXXXXX")" || return 1
  for n in "${TRUSTED_RECORDS[@]}"; do
    if [ -f "$EV/$n" ] && [ ! -L "$EV/$n" ]; then cp -- "$EV/$n" "$REC_HOLD/$n" || return 1; fi
  done
}
# A settle commit (W128) that came while this job worked: what it took back does not come back with the copies this job
# holds from before (`settle --held`, src/review/settled.ts: a commit's subject can be anyone's, so this only removes).
# The held copies are compared with the records at the commit they came from (SETTLE_SINCE), never with a parent the
# pusher chose. $1: the branch's tip. That commit not known, or more settle commits than a queue can give: the held
# records are treated as removed.
SETTLE_SINCE="${ZFORGE_CHANGE_START_TIP:-}"
settled_record() {
  local s list n f was left
  [ -z "$SETTLE_SINCE" ] || fgit cat-file -e "$SETTLE_SINCE^{commit}" 2> /dev/null || SETTLE_SINCE=""
  list="$(fgit log -E --topo-order -6 --format=%H --grep="^zforge: settle for $ID\$" "$1" --not "$BASE_SHA" ${SETTLE_SINCE:+"$SETTLE_SINCE"})" || return 1
  [ -n "$list" ] || return 0
  if [ -z "$SETTLE_SINCE" ] || [ "$(wc -l <<< "$list")" -gt 5 ]; then list=all; fi
  for s in $list; do
    for n in ai-review.json ai-review-replies.json ai-review-decisions.json ai-review-posted.json baseline.json network.json checkpoints.json; do
      f="$EV/$n"
      [ -f "$f" ] && [ ! -L "$f" ] || continue
      was="$RUNS/settle-was/$n"
      left="$RUNS/settle-now/$n"
      mkdir -p "$RUNS/settle-was" "$RUNS/settle-now"
      rm -f -- "$was" "$left"
      if [ "$s" = all ]; then
        cp -- "$f" "$was" || return 1
      else
        fgit cat-file blob "$SETTLE_SINCE:$f" > "$was" 2> /dev/null || continue
        fgit cat-file blob "$s:$f" > "$left" 2> /dev/null || rm -f -- "$left"
      fi
      tcli settle --held "$f" --was "$was" --left "$left" || return 1
    done
  done
}
# True when the only Zforge-Verified-Code lines of $1..$2 (less what is under a commit in $3) are the "none" of settle commits (W128): they take trust away.
settle_only() {
  local c b list lines
  list="$(fgit rev-list "$1..$2" --not "$BASE_SHA" "${@:3}")" || return 1
  for c in $list; do
    b="$(fgit log -1 --format=%B "$c")" || return 1
    grep -q '^Zforge-Verified-Code' <<< "$b" || continue
    [ "${b%%$'\n'*}" = "zforge: settle for $ID" ] || return 1
    # No pipe into grep -q: it ends at the first match, and under pipefail the writer's SIGPIPE would hide the match.
    lines="$(grep -a '^Zforge-Verified-Code' <<< "$b")" || return 1
    ! grep -a -q -v -x 'Zforge-Verified-Code: none' <<< "$lines" || return 1
  done
}
records_restore() {
  local n
  [ -n "$REC_HOLD" ] || return 0
  # A missing or symlinked evidence folder fails the persist anyway.
  if [ -L "$EV" ] || [ ! -d "$EV" ]; then return 0; fi
  for n in "${TRUSTED_RECORDS[@]}"; do
    rm -rf -- "${EV:?}/$n"
    if [ -f "$REC_HOLD/$n" ]; then cp -- "$REC_HOLD/$n" "$EV/$n" || return 1; fi
  done
}
# The pull request title and body (PRT/t, PRT/b), built by the trusted CLI from pr.md, spec.md, meta.json,
# test-result.json and baseline.json on the authenticated remote tip, the measured size (no size when it cannot be
# measured), the test-integrity facts of the diff, the ticket's relations (item 5, read from the API) and the base
# (item 8, measured in the fresh repository). $1: the stage the run stands at ('' none); the rest goes to pr-body.
pr_text() {
  local n code st="${1:-}" a=()
  shift || true
  fetch_tip || return 1
  code="$(code_sig "$RTIP" || true)"
  [[ "$code" =~ ^[0-9a-f]{64}$ ]] || code=""
  a=("$@")
  [ -z "${FACTS:-}" ] || a+=(--facts "$FACTS")
  # The stage speaks of the code its facts were read from, never of a push that came after.
  [ -z "$st" ] || { [ -n "${TIP_CODE:-}" ] && [ "$TIP_CODE" != "$code" ]; } || a+=(--stage "$st")
  [ -z "$code" ] || a+=(--code "$code")
  PRT="$(mktemp -d "$RUNNER_TEMP/prt.XXXXXX")" && mkdir "$PRT/$ID" || return 1
  for n in pr.md spec.md meta.json test-result.json baseline.json cost.json ai-review.json ai-review-decisions.json deploy.json plan.md review.md test-output.txt${FX_NET:+ network.json}; do fgit cat-file blob "refs/remotes/tip:$EV/$n" > "$PRT/$ID/$n" 2> /dev/null || rm -f "$PRT/$ID/$n"; done
  # Only a test record that zforge's own commit put there is read as a result.
  [ ! -f "$PRT/$ID/test-result.json" ] || [ "$(fgit log -1 --format='%cn %ce' refs/remotes/tip -- "$EV/test-result.json")" = "zforge-bot zforge-bot@zforge.invalid" ] || echo '{"untrusted":true}' > "$PRT/$ID/test-result.json"
  fgit fetch -q --no-tags "$ORIGIN_URL" "$BASE_SHA" && fgit diff --numstat "$BASE_SHA...$RTIP" -- . ':(exclude)zforge-evidence' > "$PRT/n" 2> /dev/null || rm -f "$PRT/n"
  # The patch for the test-integrity line, in its own statement: a failure removes only "$PRT/p" (the line says unknown).
  # --text: a file with a NUL byte or a -diff attribute shows its lines, so a skip marker in it cannot hide.
  fgit diff -M -U0 --text --no-color --no-ext-diff --no-textconv "$BASE_SHA...$RTIP" -- . ':(exclude)zforge-evidence' > "$PRT/p" 2> /dev/null || rm -f "$PRT/p"
  tcli pr-body --change "$ID" --evidence-dir "$PRT" --numstat-file "$PRT/n" --patch-file "$PRT/p" --title-out "$PRT/t" --body-out "$PRT/b" --config "$ZFORGE_CONFIG" \
    --repo "$GITHUB_REPOSITORY" --git-dir "$FR" --tip "$RTIP" --base "$BASE_SHA" ${FX_NET:+--network-file "$PRT/$ID/network.json"} "${a[@]}"
}
# The description follows the run. A failure is only a warning: in a subshell, so nothing of it reaches the run.
pr_edit() {
  ( pr_text "$@" && gh pr edit "$PR" --title "$(cat "$PRT/t")" --body-file "$PRT/b" > /dev/null ) || echo "::warning::could not update the pull request description"
}
# The commit a successful deploy.json on the tip names, when its code is not the tip's code; nothing otherwise (also when
# the record or that commit cannot be read).
deployed_older() {
  local c sig
  c="$({ fgit cat-file blob "refs/remotes/tip:zforge-evidence/$ID/deploy.json" 2> /dev/null || true; } | node -e 'let r;try{r=JSON.parse(require("fs").readFileSync(0,"utf8"))}catch{}if(r&&r.success===true&&/^[0-9a-f]{40}$/.test(r.commit))process.stdout.write(r.commit)' || true)"
  [[ "$c" =~ ^[0-9a-f]{40}$ ]] || return 0
  sig="$(code_sig "$c" || true)"
  if [[ "$sig" =~ ^[0-9a-f]{64}$ ]] && [ "$sig" != "$TIP_CODE" ]; then printf '%s' "$c"; fi
}
# The run's last word on the description: left alone (PR_QUIET) once closed or merged; a STOP (or an unread one) replaces
# a PR_STAGE that invites an approval or a merge.
pr_state() {
  ! pr_gone || { PR_QUIET=1; return 0; }
  case "$PR_STAGE" in await-review | await-deploy-approval | deploy | done) ! ckpt_blocked done || PR_STAGE="$PR_AT" ;; esac
}
# A pull request closed or merged while this run works gets no further paid run or post (a failed read goes on).
pr_gone() { [ -n "$PR" ] && [ "$(tcli command classify --repo "$GITHUB_REPOSITORY" --pr "$PR" --event run)" = closed ]; }
# The spec.md, plan.md and ticket.md blob ids CI last stamped: the newest record comment on the pull request whose author
# is github-actions[bot] (no one else posts as it). Prints "<spec> <plan> <ticket>", none for each when there is no record
# (a record written before ticket.md was stamped says unset: its ticket blob is not compared, b4).
stamped_ids() {
  local json
  json="$(gh api "repos/$GITHUB_REPOSITORY/issues/$PR/comments" --paginate --slurp)" || return 1
  printf '%s' "$json" | node -e 'let p;try{p=JSON.parse(require("fs").readFileSync(0,"utf8"))}catch{process.exit(1)}let s="none none none";for(const c of [p].flat(2)){const m=c&&c.user&&c.user.login==="github-actions[bot]"&&typeof c.body==="string"&&/<!-- zforge:stamped spec=([0-9a-f]{40}|none) plan=([0-9a-f]{40}|none)(?: ticket=([0-9a-f]{40}|none))? -->/.exec(c.body);if(m)s=m[1]+" "+m[2]+" "+(m[3]||"unset")}process.stdout.write(s)'
}
# A CI agent comments with the job token, as github-actions[bot] too, so a record counts only when a zforge commit on
# the branch (committer zforge-bot, no Zforge-Local-Run) holds exactly its spec and plan blobs: the commit the stamp
# pushed before posting it. A record the agent made up names blobs no such commit holds, and is ignored.
stamp_backed() {
  local c
  for c in $(fgit log --format=%H --committer='^zforge-bot <zforge-bot@zforge\.invalid>' --invert-grep --grep='^Zforge-Local-Run:' refs/remotes/tip 2> /dev/null); do
    # Only the stamp and evidence commits (never a format commit, which holds whatever the tip had).
    case "$(fgit log -1 --format=%s "$c" 2> /dev/null || true)" in "zforge: stamp for $ID" | "zforge: evidence for $ID ("*) ;; *) continue ;; esac
    [ "$(fgit rev-parse -q --verify "$c:$EV/spec.md" 2> /dev/null || echo none) $(fgit rev-parse -q --verify "$c:$EV/plan.md" 2> /dev/null || echo none) $(if [ "$3" = unset ]; then echo unset; else fgit rev-parse -q --verify "$c:$EV/ticket.md" 2> /dev/null || echo none; fi)" != "$1 $2 $3" ] || return 0
  done
  return 1
}
# The record of the ids just stamped, saying what changed ($1: the file names; $2: the spec, plan and ticket ids now; $3:
# the spec and plan ids stamped before), decided per document: one not stamped before is not called changed. A changed
# ticket voids the approvals of the spec.
stamped_comment() {
  local changed="" of="" fresh="" text it=it
  local -a r=($2) was=($3)
  if [[ "$1" == *spec.md* ]]; then if [ "${was[0]}" = none ]; then fresh="the spec"; else changed="the spec" of="the spec"; fi; fi
  if [[ "$1" == *plan.md* ]]; then if [ "${was[1]}" = none ]; then fresh="${fresh:+$fresh and }the plan"; else changed="${changed:+$changed and }the plan" of="${of:+$of and }the plan"; fi; fi
  if [[ "$1" == *ticket.md* ]]; then
    if [ "${was[0]}" = none ]; then fresh="${fresh:+$fresh and }the ticket"; else changed="${changed:+$changed and }the ticket"; [[ "$of" == *"the spec"* ]] || of="the spec${of:+ and $of}"; fi
  fi
  if [ -z "$changed" ]; then text="**zforge recorded $fresh. An approval older than that text does not count.**"
  else
    if [ "$of" = "$changed" ]; then if [[ "$of" == *" and "* ]]; then it=them; fi; else it="$of"; fi
    text="**${changed^} changed. Approvals of $it from before the change no longer count.**"$'\n\n''> [!IMPORTANT]'$'\n'"> **Your turn: approve $of again**, unless the label was added after this comment, or zforge goes on by itself."
    [ -z "$fresh" ] || text+=$'\n\n'"zforge also recorded $fresh. An approval older than that text does not count."
  fi
  comment "<!-- zforge:stamped spec=${r[0]} plan=${r[1]} ticket=${r[2]} -->
$text"
}
# Adds to the prompt of stage $1 the next free number and what zforge renamed (numbers note); without numberedFiles, or
# when anything fails, nothing. No command substitution around fetch_tip: it makes $FR anew.
numbers_note() {
  local note=""
  case "$1" in draft-plan | build | verify | ai-review) ;; *) return 0 ;; esac
  grep -q numberedFiles "$ZFORGE_CONFIG" || return 0
  { fetch_tip && base_full && note="$(tcli numbers note --git-dir "$FR" --tip "$RTIP" --base "$BASE_SHA" --change "$ID" --stage "$1" --repo "$GITHUB_REPOSITORY" --config "$ZFORGE_CONFIG")"; } \
    || { echo "::warning::the numbered files could not be read for the prompt"; note=""; }
  ZFORGE_PROMPT+="$note"
}
# Before a deploy (numbers deploy): numbered files are looked at once more, and the record that this deploy begins is
# pushed on top of DEPLOY_TIP, which stays the commit that is deployed. It needs GitHub: before net_open_for_deploy.
numbers_begin() {
  local r="" c
  grep -q numberedFiles "$ZFORGE_CONFIG" || return 0
  if fetch_tip && [ "$RTIP" = "$DEPLOY_TIP" ] && base_full     && r="$(tcli numbers deploy --git-dir "$FR" --tip "$DEPLOY_TIP" --change "$ID" --default-branch "$DEFAULT_BRANCH" --repo "$GITHUB_REPOSITORY" --pr "$PR" --config "$ZFORGE_CONFIG")"; then
    case "$r" in
      none) return 0 ;;
      stop) COMMENTED=1; return 1 ;;
      "began "*)
        c="${r#began }"
        [[ "$c" =~ ^[0-9a-f]{40}$ ]] && tgit fetch -q --no-tags "$FR" "$c" && tgit update-ref "refs/remotes/origin/zforge/$ID" "$c" && tgit reset -q --mixed "$c" && return 0
        ;;
    esac
  fi
  stopped "the numbers of its files could not be checked, so nothing was deployed" "$(try_again)" "[run log]($RUN_URL)"
  return 1
}
# A reviewer's STOP in checkpoints.json (checkpoint stops) holds back the step $1 (plan, build or done): returns 0 then,
# its comment posted once; 1 when none holds. A person's /dismiss stop read here is persisted. A failed check holds back
# and is not run again (CKPT_FAILED); PR_AT then names no state.
ckpt_blocked() {
  local was note tip rc=0
  [ -z "${CKPT_FAILED:-}" ] || { PR_AT=none; return 0; }
  grep -q '"stop"' "$EV/checkpoints.json" 2> /dev/null || return 1
  was="$(sha256sum < "$EV/checkpoints.json")"
  note="$(mktemp "$RUNNER_TEMP/stop.XXXXXX")" || return 0
  tcli checkpoint stops --change "$ID" --code "${TIP_CODE:-unknown}" --before "$1" --note-out "$note" ${PR:+--pr "$PR" --repo "$GITHUB_REPOSITORY"} --config "$ZFORGE_CONFIG" >&2 || rc=$?
  if [ "$was" != "$(sha256sum < "$EV/checkpoints.json")" ]; then
    TESTS_RAN=""
    if tip="$(own_sha)" && persist_evidence await-decision "$tip"; then evidence_times; else echo "::warning::the STOP records could not be persisted"; fi
  fi
  case "$rc" in
    0) return 1 ;;
    3) PR_AT=stopped-by-reviewer; [ ! -s "$note" ] || comment "$(cat -- "$note")" ;;
    *) CKPT_FAILED=1 PR_AT=none; stopped "the STOP records of zforge/$ID could not be checked" "comment \`/zforge\` to try again." "The [run log]($RUN_URL) says why." ;;
  esac
}
# Trusted: what the checkpoint records of this run are worth, judged by its output (checkpoint confirm). Sets CKPT (ok,
# stop, unconfirmed) and writes CKPT_NOTE, the comment about records that do not count.
ckpt_confirm() {
  local code=unknown before="$RUNS/ckpt-$ITER-before.json"
  if fetch_tip; then
    code="$(code_sig "$RTIP" || echo unknown)"
    # A checkpoints.json the agent pushed and did not keep would stay on the branch: it is judged like any other.
    if [ ! -e "$EV/checkpoints.json" ] && fgit cat-file -e "$RTIP:$EV/checkpoints.json" 2> /dev/null; then echo '[]' > "$EV/checkpoints.json" || :; fi
  fi
  if CKPT="$(tcli checkpoint confirm --change "$ID" --from "$result" --before "$before" --stage "$stage" --code "$code" --note-out "$CKPT_NOTE" --config "$ZFORGE_CONFIG")"; then return 0; fi
  CKPT=ok
  echo "::error::the checkpoint records of this run could not be checked; the records from before the run are kept"
  rm -rf -- "$EV/checkpoints.json"
  if [ -f "$before" ]; then cp -- "$before" "$EV/checkpoints.json" || :; else echo '[]' > "$EV/checkpoints.json" || :; fi
  return 1
}
# The agent's own comment: it writes zforge-work/say.md and trusted code posts it. say_take copies it after the agent has
# ended and before work_close; only a small regular file (no link, no pipe) is read.
say_take() {
  local f=zforge-work/say.md copy="$RUNS/say-$ITER.md"
  SAY=""
  if [ ! -e "$f" ] && [ ! -L "$f" ]; then return 0; fi
  rm -f -- "$copy"
  if [ -L zforge-work ] || [ -L "$f" ] || [ ! -f "$f" ] || [ "$(stat -c %h -- "$f" 2> /dev/null)" != 1 ] \
    || ! dd if="$f" of="$copy" iflag=nofollow,nonblock bs=512 count=40 status=none 2> /dev/null || [ "$(wc -c < "$copy")" -gt 20000 ]; then
    echo "::warning::zforge-work/say.md was not posted: it must be a regular file of at most 20,000 bytes"
    return 0
  fi
  SAY="$copy"
}
# A person's /zforge fix: the agent's answers, copied as say_take copies (nothing that is not a small regular file).
answers_take() {
  local f=zforge-work/review/answers.json
  rm -f -- "$RUNS/answers-$ITER.json"
  [ -n "${HUMAN_FIX:-}" ] && [ -z "${CI_FIX_RUN:-}" ] || return 0
  if [ -L zforge-work ] || [ -L zforge-work/review ] || [ -L "$f" ] || [ ! -f "$f" ] || [ "$(stat -c %h -- "$f" 2> /dev/null)" != 1 ]; then return 0; fi
  dd if="$f" of="$RUNS/answers-$ITER.json" iflag=nofollow,nonblock bs=512 count=200 status=none 2> /dev/null || rm -f -- "$RUNS/answers-$ITER.json"
}
# A trusted commit on the remote tip (its tree, pushed with a lease, as cmd_claim does it) with the trailer lines $2. The
# first gives a claim back: the claim then does not count.
give_back() {
  local tip commit
  fresh_repo
  tip="$(own_sha)" || return 1
  fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip" || return 1
  [ "$(fgit rev-parse refs/remotes/tip)" = "$tip" ] || return 1
  commit="$(printf 'zforge: %s for %s\n\n%s\n' "$1" "$ID" "$2" | GIT_AUTHOR_NAME=zforge-bot GIT_AUTHOR_EMAIL=zforge-bot@zforge.invalid \
    GIT_COMMITTER_NAME=zforge-bot GIT_COMMITTER_EMAIL=zforge-bot@zforge.invalid fgit commit-tree "$tip^{tree}" -p "$tip")" || return 1
  fgit push -q --force-with-lease="refs/heads/zforge/$ID:$tip" "$ORIGIN_URL" "$commit:refs/heads/zforge/$ID" || return 1
}
ROAD_ARGS=()
ROAD_STOP=""
ROAD_DIFF=""
ROAD_FORMAT=""
HANDLED_WHY="a commit pushed during the run carries a line that only zforge's own commits may carry (Zforge-Command-Handled, Zforge-Ticket-Sig, Zforge-Usage-Limit, Zforge-Fix-Unanswered, Zforge-Fix-Answer, Zforge-Road, Zforge-Deploy-Began or Zforge-Renumbered)"
# The newest commit of zforge at $1 or before it with a line that matches $2 (format $3).
road_commit_with() {
  fgit log -E --all-match --topo-order -1 --format="$3" --grep="$(own_re)" --grep="$2" "$1" --not "$BASE_SHA"
}
ROAD_STOPPED='^Zforge-Road: stopped [0-9a-f]{64}$'
# Sets ROAD_ARGS, what `facts` decides the road from, out of the fresh repo's refs/remotes/tip: the Zforge-Road lines of
# the change's own commits, whether any commit of the branch ever touched the plan, the diff of a change built short,
# and the times of the stop records that an approval must be later than. ROAD_STOP is the time of the newest one, only
# while its code is the present one and no other code stood on the branch since. 1: a read failed.
road_read() {
  local log planned mb diff at stop c
  ROAD_DIFF=""
  log="$(own_log refs/remotes/tip --not "$BASE_SHA")" || return 1
  planned="$(fgit log --full-history -1 --format=%H refs/remotes/tip --not "$BASE_SHA" -- "$EV/plan.md")" || return 1
  if [ -n "$planned" ]; then planned=yes; else planned=no; fi
  ROAD_ARGS=(--road-planned "$planned")
  if grep -qx 'Zforge-Road: full' <<< "$log"; then
    ROAD_ARGS+=(--road-line full)
    c="$(road_commit_with refs/remotes/tip '^Zforge-Road: full$' %H)" && at="$(road_commit_with "$c" "$ROAD_STOPPED" %cI)" || return 1
    [ -z "$at" ] || ROAD_ARGS+=(--road-full-stop "$at")
  fi
  if grep -qx 'Zforge-Road: short' <<< "$log"; then
    # Against main as it was merged into the branch: newer than the job's start after an "Update branch".
    fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/$DEFAULT_BRANCH:refs/remotes/main" \
      && mb="$(fgit merge-base refs/remotes/main refs/remotes/tip)" && diff="$(mktemp "$RUNNER_TEMP/road.XXXXXX")" \
      && fgit --attr-source=4b825dc642cb6eb9a060e54bf8d69288fbee4904 diff --raw --numstat -z --no-renames --no-ext-diff --no-textconv --ignore-submodules=none "$mb" refs/remotes/tip > "$diff" || return 1
    ROAD_ARGS+=(--road-line short --road-diff "$diff")
    ROAD_DIFF="$diff"
  fi
  ROAD_STOP=""
  stop="$(road_commit_with refs/remotes/tip "$ROAD_STOPPED" %H)" || return 1
  [ -n "$stop" ] || return 0
  log="$(fgit log -1 --format=%B "$stop")" && c="$(fgit rev-list --first-parent "$stop..refs/remotes/tip")" || return 1
  grep -qx "Zforge-Road: stopped $TIP_CODE" <<< "$log" || return 0
  for c in $c; do [ "$(code_sig "$c")" = "$TIP_CODE" ] || return 0; done
  ROAD_STOP="$(fgit log -1 --format=%cI "$stop")" || return 1
  [ -z "$ROAD_STOP" ] || ROAD_ARGS+=(--road-stop "$ROAD_STOP")
}
# A commit of zforge on the tip this iteration read, with the lines $1, pushed with a lease; the workspace follows. With
# $2 the change is accepted as built: the full check must not be completed by records of a verify run from before.
road_commit() {
  local tip idx tree commit blob
  if [ -n "${2:-}" ]; then
    [ ! -f "$EV/checkpoints.json" ] || tcli checkpoint drop --change "$ID" --id pre-done --config "$ZFORGE_CONFIG" > /dev/null || return 1
    rm -f -- "$EV/review.md" "$EV/security.md"
  fi
  fresh_repo
  tip="$(own_sha)" || return 1
  [ "$tip" = "$TIP_SHA" ] || return 1
  fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip" || return 1
  [ "$(fgit rev-parse refs/remotes/tip)" = "$tip" ] || return 1
  idx="$(mktemp -d "$RUNNER_TEMP/idx.XXXXXX")/index" || return 1
  GIT_INDEX_FILE="$idx" fgit read-tree "$tip" || return 1
  if [ -n "${2:-}" ]; then
    GIT_INDEX_FILE="$idx" fgit update-index --force-remove -- "$EV/review.md" "$EV/security.md" || return 1
    if [ -f "$EV/checkpoints.json" ] && [ ! -L "$EV/checkpoints.json" ]; then
      blob="$(fgit hash-object -w --no-filters --stdin < "$EV/checkpoints.json")" || return 1
      GIT_INDEX_FILE="$idx" fgit update-index --add --cacheinfo "100644,$blob,$EV/checkpoints.json" || return 1
    fi
  fi
  tree="$(GIT_INDEX_FILE="$idx" fgit write-tree)" || return 1
  commit="$(printf 'zforge: road for %s\n\n%s\n' "$ID" "$1" | GIT_AUTHOR_NAME=zforge-bot GIT_AUTHOR_EMAIL=zforge-bot@zforge.invalid \
    GIT_COMMITTER_NAME=zforge-bot GIT_COMMITTER_EMAIL=zforge-bot@zforge.invalid fgit commit-tree "$tree" -p "$tip")" || return 1
  fgit push -q --force-with-lease="refs/heads/zforge/$ID:$tip" "$ORIGIN_URL" "$commit:refs/heads/zforge/$ID" || return 1
  tgit fetch -q --no-tags "$FR" "$commit" || return 1
  tgit update-ref "refs/remotes/origin/zforge/$ID" "$commit" || return 1
  tgit reset -q --mixed "$commit"
}
# A comment of zforge about the road: the kind and what it needs.
road_say() {
  tcli gate --repo "$GITHUB_REPOSITORY" --pr "$PR" --requesters "${REQUESTERS:-}" --id "$ID" --tier "$TIER" --config "$ZFORGE_CONFIG" --kind "$@"
}
# Once per code (its marker): what a person is asked about a change that no longer fits the short road.
road_stop_say() {
  road_say road-stop --code "$1" --facts "$FACTS" || echo "::warning::the comment about the short road could not be posted"
}
# The AI review on the short road: what is missing on purpose, what it checks besides, and what was merged in.
road_note() {
  local n
  fetch_tip && base_full && n="$(tcli update road-note --git-dir "$FR" --tip "$RTIP" --base "$BASE_SHA" --change "$ID" --road-diff "$ROAD_DIFF" --config "$ZFORGE_CONFIG")" && [ -n "$n" ] || return 1
  ZFORGE_PROMPT+="$n"
}
# What the agent of stage $1 is told of the road; the skills say what it changes. The note of the AI review lists what
# was merged in itself, so a turn of the merge line adds no second list.
road_prompt() {
  case "$1/$ZFORGE_ROAD" in
    build/short | verify/short | ai-fix/short | ai-fix/over) ZFORGE_PROMPT+=" Road: short." ;;
    build/full | verify/full | ai-fix/full) ZFORGE_PROMPT+=" Road: full." ;;
    ai-review/full) ZFORGE_PROMPT+=" Road: full. A person accepted this change as built: plan.md is missing on purpose, and that is no finding." ;;
    ai-review/short) road_note || { stopped "the note for the AI review of this small change could not be written, so the review did not run" "$(try_again)" "[run log]($RUN_URL)"; return 1; } ;;
  esac
}
# A change waiting at the stop has no plan document, so no text may ask to approve one: the name of its wait instead of $1.
road_wait() {
  if [ "$1" = await-plan-approval ] && [ "$ZFORGE_ROAD" = over ]; then echo await-road; else echo "$1"; fi
}
# The deploy job on the short road: zforge's record stands in for the agent's pre-deploy checkpoint. It is saved on the
# branch before the deploy job reads the tip it deploys.
small_saved() {
  [ "$ZFORGE_ROAD" = short ] || return 0
  [ "${ZFORGE_LOCAL:-0}" != 1 ] || EV_AT="$(tgit rev-parse -q --verify HEAD)"
  local attempt
  if small_deploy; then
    # As often as the other records are pushed: one dropped connection or a push in that second is no reason to stop.
    PERSIST_SENT=-
    for attempt in 1 2 3; do
      if persist_evidence deploy ""; then PERSIST_SENT=""; return 0; fi
      [ -n "$PERSIST_LEASE_FAIL${PERSIST_NET_FAIL:-}" ] || break
    done
    PERSIST_SENT=""
  fi
  stopped "the record before the deploy could not be saved, so nothing was deployed" "$(try_again)" "[run log]($RUN_URL)"
  return 1
}
# A label that came too late or sits on a high-risk change, or that opened the short road after "spec ready", is told
# once; the CLI says whether there is anything to say.
road_late() {
  local planned=""
  [ ! -f "$EV/plan.md" ] || planned=--planned
  [ -z "$PR" ] || { [ "$ZFORGE_ROAD" != short ] && [[ "$FACTS" != *'"asked":true'* ]]; } || gate road-ignored --facts "$FACTS" $planned
}
# The facts could not be read. A deploy job of a change built short says what that leaves open.
facts_failed() {
  [ -n "${DEPLOY_JOB:-}" ] && [[ " ${ROAD_ARGS[*]} " == *' --road-line short '* ]] || return 0
  stopped "GitHub or the records of this change could not be read, so zforge cannot tell whether it still takes the short road; nothing was deployed" "$(try_again)" "[run log]($RUN_URL)"
}
# The deploy on the short road asks for zforge's own record: only for this code, with its tests and AI review green.
small_deploy() {
  [ "$CODE_OK" = yes ] && [ "$(node -e 'process.stdout.write(String(JSON.parse(process.argv[1]).aiReview?.green===true))' "$FACTS")" = true ] || return 1
  tcli checkpoint small-deploy --change "$ID" --code "$TIP_CODE" --config "$ZFORGE_CONFIG" > /dev/null
}
# Stage await-plan-approval of a change that grew (road over), before anything else touches the branch. 0: accepted and
# recorded (read the branch again); 1: it waits for a person; 2: the record could not be saved.
road_over() {
  if [ "$(node -e 'process.stdout.write(String(JSON.parse(process.argv[1]).road?.accepted===true))' "$FACTS")" = true ]; then
    # The comment first: without it the line in the commit does not count (acceptedAsBuilt).
    road_say road-accepted --code "$TIP_CODE" && road_commit $'Zforge-Road: full\nZforge-Verified-Code: none' accepted || return 2
    return 0
  fi
  [ -n "$ROAD_STOP" ] || road_commit "Zforge-Road: stopped $TIP_CODE" || return 2
  road_stop_say "$TIP_CODE"
  return 1
}
# Stage verify on the short road: zforge's tests and the evidence check alone. 0: verified, next pass; 1: the verify agent
# runs in this pass (red tests, incomplete evidence, or nothing that can be recorded); 2: the records could not be saved.
short_verify() {
  local attempt pok="" raced="" stage=verify
  TESTS_RAN="" TESTED_SIG="" SYNC_FAILED="" FMT_COMMITTED="" SHORT_SAVED=""
  sync_to_pushed || return 1
  # What the build pass and zforge's tests left is no news; a fix run reports nothing itself (AGENT_UNSEEN).
  [ -z "${AGENT_UNSEEN:-}" ] || [ -z "$DISCARDED" ] || side_comment "$(discarded_note)"
  AGENT_UNSEEN=""
  # A format commit here voids nothing: no review was made before it. ROAD_FORMAT: set where there is a format step.
  [ -z "${ROAD_FORMAT:-}" ] || "$ROAD_FORMAT"
  tested_code
  [ -n "$TESTED_SIG" ] && [ -z "$DEPS_STALE" ] || return 1
  # The formatter, and then the tests, ran the repository's code: a new copy of the CLI each time.
  extract_trusted && trusted_tests && extract_trusted || return 1
  if grep -q '"stop"' "$EV/checkpoints.json" 2> /dev/null; then
    tcli checkpoint stops --change "$ID" --code "$TESTED_SIG" ${PR:+--pr "$PR" --repo "$GITHUB_REPOSITORY"} --config "$ZFORGE_CONFIG" > /dev/null || echo "::warning::the STOP records could not be refreshed"
  fi
  tcli evidence verify --change "$ID" --exclude deploy.json --config "$ZFORGE_CONFIG" || return 1
  PERSIST_SENT=-
  for attempt in 1 2 3; do
    if persist_evidence verify "$TIP_SHA"; then pok=1; break; fi
    if [ -n "$PERSIST_LEASE_FAIL" ]; then raced=1; elif [ -z "${PERSIST_NET_FAIL:-}" ]; then break; fi
  done
  PERSIST_SENT=""
  SHORT_SAVED="$pok"
  if [ -z "$pok" ]; then
    if [ -n "${PERSIST_HANDLED:-}" ]; then
      PRE_HEAD="$TIP_SHA" PRE_REMOTE_TIP="$TIP_SHA" REWIND_PENDING=1
      rewind_unpersisted "$HANDLED_WHY"
    else
      stopped "the records of step verify could not be saved" "$(try_again)" "[run log]($RUN_URL)"
    fi
    return 2
  fi
  if [ -n "$raced" ]; then
    raced_note verify
    LAST=""
  fi
  [ -z "$PERSIST_FORGED" ] || comment "**An earlier verification no longer counts.**

zforge cleared the verification record at step \`verify\`: a commit pushed during the run carries a \`Zforge-Verified-Code\` line, which only zforge's own record commits may carry (or the commits pushed during the run could not be read). zforge did not trust it, and a later run verifies the code again."
  # After a race the branch is read again first: nobody has measured the code that came in.
  [ "$PERSIST_VCODE" != none ] || { [ -n "$raced" ]; return; }
  [ "$(type -t own_verified)" != function ] || own_verified
}
EV="zforge-evidence/$ID"
RUNS="$RUNNER_TEMP/zforge-runs"
mkdir -p "$RUNS"
# The network limit: the accounts that run repository code must not list or read the run's files (row N21).
[ "${ZFORGE_NET:-}" != on ] || chmod 700 "$RUNS"
ITER=0
TIER=""
FACTS=""
PRE_HEAD=""
PRE_REMOTE_TIP=""
RUN_SINCE=""
STOP_WHY=""
SPEC_AT=""
PLAN_AT=""
SPEC_SENT=""
PLAN_SENT=""
PERSISTED=""
PERSIST_CREATED=""
PERSIST_LEASE_FAIL=""
REWIND_DROPPED=""
REVOKE_TEXT=""
TESTS_RAN=""
TESTED_SIG=""
TESTS_FAILED=""
LINKS_BAD=""
SYNC_FAILED=""
EV_AT=""
DISCARDED=""
PERSIST_VCODE=""
PERSIST_FORGED=""
# The commit of a push whose answer was lost; "-" while a loop of attempts runs and none was, empty outside one.
PERSIST_SENT=""
VERIFIED_AT=""
TIP_CODE=""
CODE_OK=no
REVIEW_COMMITS=""
STAGE=""
# Trusted commits (evidence persistence) always carry the real current date.
unset GIT_AUTHOR_DATE GIT_COMMITTER_DATE
FR=""
TDIR=""
TSUM=""
HARNESS_TIMEOUT=1200
# Paths the agent must never change; nonexistent ones are fine as pathspecs.
# The OpenCode paths stay although its support was removed (2026-12-16): a member's local OpenCode would read them.
PROTECTED=(.zforge zforge-packs .claude .github/workflows .github/actions .github/skills .github/agents .github/hooks .github/copilot .github/instructions .agents .opencode opencode.json opencode.jsonc .github/copilot-instructions.md .github/mcp.json .mcp.json AGENTS.md CLAUDE.md zforge.yaml CODEOWNERS .github/CODEOWNERS docs/CODEOWNERS .github/dependabot.yml .github/dependabot.yaml .npmrc .gitattributes .gitmodules '.yarnrc*' bunfig.toml .github/scripts .github/renovate.json .github/renovate.json5 renovate.json renovate.json5 .renovaterc .renovaterc.json .github/zizmor.yml .github/zizmor.yaml zizmor.yml zizmor.yaml .github/actionlint.yml .github/actionlint.yaml)
PROTECTED_RE=$'\t(\\.zforge/|zforge-packs/|\\.claude/|\\.github/workflows/|\\.github/actions/|\\.github/(skills|agents|hooks|copilot|instructions)/|\\.agents/|\\.opencode/|opencode\\.jsonc?$|\\.github/copilot-instructions\\.md$|\\.github/mcp\\.json$|\\.mcp\\.json$|AGENTS\\.md$|CLAUDE\\.md$|zforge\\.yaml$|CODEOWNERS$|\\.github/CODEOWNERS$|docs/CODEOWNERS$|\\.github/dependabot\\.ya?ml$|\\.npmrc$|\\.gitattributes$|\\.gitmodules$|bunfig\\.toml$|\\.yarnrc[^/]*$|\\.github/scripts/|\\.github/renovate\\.json5?$|renovate\\.json5?$|\\.renovaterc(\\.json)?$|\\.github/zizmor\\.ya?ml$|zizmor\\.ya?ml$|\\.github/actionlint\\.ya?ml$)'
# TRUST MODEL: the workspace .git object database is untrusted after the first agent run. Trust anchors are captured
# BEFORE any agent run, in shell variables only: the default-branch commit, the origin URL, .git/config, and the
# blob ids of the protected files at BASE_SHA. Every later trusted read comes from an authenticated fresh repo.
# With the network limit on, .git has been in another account's hands since the set-up step: a later step believes only
# the copy that step kept (net_keep), in a folder of the runner's user alone, made before any code of the pull request ran.
AGENT_GIT_BAD=""
if [ "${ZFORGE_NET:-}" = on ]; then
  NET_KEEP="$RUNNER_TEMP/zforge-gitcfg"
  if ! { [ ! -L "$NET_KEEP" ] && SNAP_CFG="$(cat -- "$NET_KEEP/config" && echo x)" && BASE_SHA="$(cat -- "$NET_KEEP/base")" \
    && ORIGIN_URL="$(git config -f "$NET_KEEP/config" --get remote.origin.url)" && [[ "$BASE_SHA" =~ ^[0-9a-f]{40}$ ]]; }; then
    echo "::error::the copy of .git/config kept for the network limit is missing"
    exit 1
  fi
else
  BASE_SHA="$(tgit rev-parse "origin/$DEFAULT_BRANCH")"
  ORIGIN_URL="$(git config --get remote.origin.url)"
  SNAP_CFG="$(cat "$GITDIR/config"; echo x)"
fi
# New bare repo; everything in it arrives through git fetch, which verifies every object's hash.
fresh_repo() {
  if [ -n "$FR" ]; then rm -rf "${FR:?}"; fi
  FR="$(mktemp -d "$RUNNER_TEMP/fresh.XXXXXX")" || return 1
  fgit init -q --bare "$FR"
}
fetch_base() {
  fgit fetch -q --no-tags --depth=1 "$ORIGIN_URL" "$BASE_SHA"
}
# c6: BASE_SHA with its full history in $FR (unshallowed), as every scan scoped with --not "$BASE_SHA" (M1) needs.
base_full() {
  if [ -f "$FR/shallow" ]; then fgit fetch -q --no-tags --unshallow "$ORIGIN_URL" "$BASE_SHA"
  elif ! fgit cat-file -e "$BASE_SHA^{commit}" 2> /dev/null; then fgit fetch -q --no-tags "$ORIGIN_URL" "$BASE_SHA"; fi
}
# Protected-path signature of a commit: its ls-tree records for the protected paths. NUL-terminated (-z) so quoted or
# non-ASCII names are never mangled; converted to lines only for storing in a variable (a newline in a file name
# makes the comparison fail, i.e. closed).
prot_sig() {
  fgit ls-tree -r -z "$1" | { grep -z -E "$PROTECTED_RE" || true; } | tr '\0' '\n'
}
# CODE SIG of a commit (in $FR): sha256 of its full ls-tree -r -z records (paths, modes and blob ids) EXCEPT the
# zforge record files, i.e. only regular non-executable files with a known record name directly in
# zforge-evidence/<this change id>/. Everything else under zforge-evidence/ (other names, subfolders, other change
# ids, symlinks, mode changes) is part of the signature, so content verified code could reach there cannot change
# after verification without moving the signature, while evidence-only zforge commits keep it.
RECORD_NAMES='meta\.json|spec\.md|plan\.md|review\.md|security\.md|test-output\.txt|test-result\.json|cost\.json|checkpoints\.json|deploy\.json|pr\.md|ticket\.md|baseline\.json|ai-review\.json|ai-review-replies\.json|ai-review-decisions\.json|ai-review-posted\.json|review-findings\.json|review-e2e\.md|review-e2e\.json|review-e2e-log\.jsonl|review-replies-input\.json|review-fix-empty\.json|network\.json|review-e2e-[0-9]+\.png'
code_sig() {
  local idre="${ID//./\\.}"
  fgit cat-file -e "$1^{commit}" 2> /dev/null || return 1
  fgit ls-tree -r -z "$1" | { grep -z -v -E "^100644 blob [0-9a-f]+"$'\t'"zforge-evidence/$idre/($RECORD_NAMES)\$" || true; } | sha256sum | cut -c1-64
}
# Symlinks of commit $1 (in $FR) that resolve into zforge-evidence/ (chains and relative paths followed lexically,
# component by component; an absolute target, or one leaving the repository, counts when it names zforge-evidence),
# and every symlink inside zforge-evidence/. Prints the offending paths (at most 10, sanitised); empty when none.
ev_links() {
  local meta path mode type blob
  if ! fgit cat-file -e "$1^{commit}" 2> /dev/null; then
    echo "(commit-unreadable)"
    return 0
  fi
  while IFS=$'\t' read -r -d '' meta path; do
    read -r mode type blob <<< "$meta"
    [ "$mode" = 120000 ] || continue
    printf '%s\0%s\0' "$path" "$(fgit cat-file blob "$blob")"
  done < <(fgit ls-tree -r -z "$1") | node -e 'const b=require("fs").readFileSync(0,"utf8").split("\0");const L=new Map();for(let i=0;i+1<b.length;i+=2)L.set(b[i],b[i+1]);const E="zforge-evidence";const into=(p,t)=>{if(t.startsWith("/"))return t.split("/").includes(E);let todo=t.split("/"),cur=p.split("/").slice(0,-1),hops=0;while(todo.length){const c=todo.shift();if(c===""||c===".")continue;if(c===".."){if(cur.length===0)return todo.includes(E);cur.pop();continue}cur.push(c);if(cur[0]===E)return true;const k=cur.join("/");if(L.has(k)){if(++hops>40)return true;const t2=L.get(k);cur.pop();if(t2.startsWith("/"))return t2.split("/").includes(E);todo=t2.split("/").concat(todo)}}return false};const bad=[];for(const [p,t] of L)if(p===E||p.startsWith(E+"/")||into(p,t))bad.push(p.replace(/[^A-Za-z0-9._\/-]/g,"?"));process.stdout.write(bad.slice(0,10).join(" "))'
}
# Value of the newest Zforge-Verified-Code trailer on this change's own commits up to $1 ($1 --not BASE_SHA, M1: a
# commit merged in from the default branch never counts; in $FR, which must hold BASE_SHA's history; topological order,
# so a descendant always wins): a CODE SIG, or none (also when no commit carries one or its value is malformed). Every trusted persist commit
# carries one, so a trailer the agent pushed itself is always superseded by its run's persist commit. A person with push
# access can still write one: a RECORD, not a security boundary against them (the deploy job compares the run job's
# output instead).
verified_trailer() {
  local v
  base_full || true
  v="$({ fgit log --topo-order -1 --format=%B --grep='^Zforge-Verified-Code: ' "$1" --not "$BASE_SHA" 2> /dev/null || true; } | sed -n -E 's/^Zforge-Verified-Code: ([0-9a-f]{64}|none)$/\1/p' | tail -1)"
  printf '%s' "${v:-none}"
}
# Time (ISO) the CODE SIG $1 became verified on refs/remotes/tip (in $FR): walking the change's own commits (--not
# BASE_SHA, M1) newest first (topological order) over the commits that carry a Zforge-Verified-Code trailer (valued as verified_trailer does: the last valid
# value, else none), the committer date of the OLDEST one in the unbroken run whose value is $1; empty when the newest
# trailer differs, when there is none, or on any read error (fail closed: no deploy approval then counts). A code
# change verified again starts a new run, so the time moves forward and an earlier approval is stale; evidence-only
# commits (the deploy agent's run included) carry the value forward and keep it. Hardening: the result is the LATEST
# committer date among that oldest commit and every older commit down to and including the one that ends the run (the
# code pushes since the previous verification), so a backdated trailer commit cannot pull the time before them.
verified_since() {
  base_full || true
  { fgit log --topo-order -z --format='%ct%n%B' refs/remotes/tip --not "$BASE_SHA" 2> /dev/null || true; } | node -e 'const s=process.argv[1];const rs=require("fs").readFileSync(0,"utf8").split("\0");let o=false,mx=0,bad=false;for(const r of rs){if(r.trim()==="")continue;const i=r.indexOf("\n");const ct=Number(i<0?r:r.slice(0,i));if(!Number.isFinite(ct)||ct<=0){bad=true;break}const ls=(i<0?"":r.slice(i+1)).split("\n");let t=null;if(ls.some((l)=>l.startsWith("Zforge-Verified-Code: "))){const v=ls.map((l)=>/^Zforge-Verified-Code: ([0-9a-f]{64}|none)$/.exec(l)).filter(Boolean);t=v.length?v[v.length-1][1]:"none"}if(t===null){if(o)mx=Math.max(mx,ct);continue}if(t!==s){if(o)mx=Math.max(mx,ct);break}o=true;mx=ct}if(o&&!bad&&/^[0-9a-f]{64}$/.test(s))process.stdout.write(new Date(mx*1000).toISOString().replace(/\.\d{3}Z$/,"Z"))' "$1"
}
fresh_repo
fetch_base
BASE_LS="$(prot_sig "$BASE_SHA")"
# Fresh read-only copy of the trusted CLI and config, authenticated by BASE_SHA; called at the start of every
# iteration and again right after each run.
extract_trusted() {
  # Each step returns on failure: a caller under `if !` has errexit off. TDIR and ZFORGE_CONFIG stay empty until
  # both files were read, so a failed call never leaves an earlier copy (a later run's code could have rewritten it).
  # TSUM (sha256sum -c lines for tcli; never exported or written) takes its sums from the git blobs, not the files.
  local d cli cfg
  TDIR=""
  TSUM=""
  export ZFORGE_CONFIG=""
  fresh_repo || return 1
  fetch_base || return 1
  d="$(mktemp -d "$RUNNER_TEMP/zforge-trusted.XXXXXX")" || return 1
  fgit cat-file blob "$BASE_SHA:.zforge/zforge.mjs" > "$d/zforge-trusted.mjs" || return 1
  fgit cat-file blob "$BASE_SHA:zforge.yaml" > "$d/zforge.yaml" || return 1
  # An empty CLI would exit 0 and do nothing.
  [ -s "$d/zforge-trusted.mjs" ] && [ -s "$d/zforge.yaml" ] || return 1
  chmod 0444 "$d/zforge-trusted.mjs" "$d/zforge.yaml" || return 1
  chmod 0555 "$d" || return 1
  cli="$(fgit cat-file blob "$BASE_SHA:.zforge/zforge.mjs" | sha256sum)" || return 1
  cfg="$(fgit cat-file blob "$BASE_SHA:zforge.yaml" | sha256sum)" || return 1
  TSUM="${cli%-}$d/zforge-trusted.mjs"$'\n'"${cfg%-}$d/zforge.yaml"
  TDIR="$d"
  export ZFORGE_CONFIG="$TDIR/zforge.yaml"
}
read_agent() {
  AGENT_MODEL=""
  AGENT_EFFORT=""
  if ! { extract_trusted && AGENT_MODEL="$(tcli agent-model --config "$ZFORGE_CONFIG")" \
    && case "$AGENT_MODEL" in *$'\n'*) false ;; model=*) ;; *) false ;; esac; }; then
    echo "::error::the agent's model could not be read from zforge.yaml on the default branch; check agents in zforge.yaml there, then comment /zforge"
    return 1
  fi
  AGENT_MODEL="${AGENT_MODEL#model=}"
  if ! { AGENT_EFFORT="$(tcli agent-model --effort --config "$ZFORGE_CONFIG")" \
    && case "$AGENT_EFFORT" in effort= | effort=low | effort=medium | effort=high | effort=xhigh | effort=max) ;; *) false ;; esac; }; then
    echo "::error::the agent's effort could not be read from zforge.yaml on the default branch; check effort in zforge.yaml there, or the installed zforge is older than the workflow (run zforge update), then comment /zforge"
    return 1
  fi
  AGENT_EFFORT="${AGENT_EFFORT#effort=}"
}
extract_trusted
# meta.json's tier, or low when it is missing or unreadable. Only ever used as a FLOOR: meta.json is a record the
# agent can write, so the effective tier is always re-derived from trusted sources (effective_tier).
meta_tier() {
  node -e 'let t;try{t=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).tier}catch{}process.stdout.write(["low","medium","high"].includes(t)?t:"low")' "$EV/meta.json"
}
# A change id issue-<n> names the issue it came from; its labels are a trusted classification input.
ISSUE=""
if [[ "$ID" =~ ^issue-([0-9]+)$ ]]; then ISSUE="${BASH_REMATCH[1]}"; fi
# Effective tier = max(meta.json tier, trusted classify of the PR's changed paths + labels (current and ever added)
# + the issue's labels), recomputed every iteration with the trusted CLI and gh. When it is higher than meta.json's,
# the trusted raise-tier rewrites meta.json (tier + gates from the config). Sets TIER.
effective_tier() {
  local m args=()
  m="$(meta_tier)"
  if [ -n "$PR" ]; then args+=(--pr "$PR"); fi
  if [ -n "$ISSUE" ]; then args+=(--issue "$ISSUE"); fi
  TIER="$(tcli classify "${args[@]}" --repo "$GITHUB_REPOSITORY" --floor "$m" --config "$ZFORGE_CONFIG")" || return 1
  if [ "$TIER" != "$m" ] || [ ! -f "$EV/meta.json" ]; then
    if [ -f "$EV/meta.json" ]; then
      tcli evidence raise-tier --change "$ID" --tier "$TIER" --config "$ZFORGE_CONFIG" > /dev/null || return 1
    else
      tcli evidence init --change "$ID" --tier "$TIER" --config "$ZFORGE_CONFIG" > /dev/null || return 1
    fi
  fi
}
# The subject of the commits zforge makes for this change. Another open change merged into the branch brings its own such
# commits, which are not on the default branch: a record (a Zforge-* line) is read from these subjects only.
own_re() {
  printf '^zforge: ([a-z][a-z ]* for |update zforge/)%s( |$)' "$ID"
}
# The messages of this change's own commits, in $FR; the arguments are the range.
own_log() {
  fgit log -E --grep="$(own_re)" --format=%B "$@"
}
# spec.md / plan.md on the remote tip must be absent or a regular file of at most 5 MiB: a symlink, directory or
# oversized file is never persisted (so never named in a trusted trailer) and would hide a change behind a
# backdated agent commit. Returns 1 (fail closed) otherwise.
spec_plan_ok() {
  local n meta mode type blob
  for n in spec.md plan.md; do
    meta="$(fgit ls-tree refs/remotes/tip -- "$EV/$n")" || return 1
    [ -n "$meta" ] || continue
    read -r mode type blob <<< "${meta%%$'	'*}"
    if [ "$type" != blob ] || { [ "$mode" != 100644 ] && [ "$mode" != 100755 ]; }; then
      echo "::error::$n on the remote branch is not a regular file"
      return 1
    fi
    if [ "$(fgit cat-file -s "$blob")" -gt 5242880 ]; then
      echo "::error::$n on the remote branch is larger than 5 MiB"
      return 1
    fi
  done
}
# The newest Zforge-Ticket-Sig on this change's own commits (refs/remotes/tip, not those of the default branch tip: M1),
# in $FR; empty when none.
ticket_snap() {
  base_full || true
  { fgit log -E --all-match --topo-order -1 --format=%B --grep='^Zforge-Ticket-Sig: ' --grep="$(own_re)" refs/remotes/tip --not "$BASE_SHA" 2> /dev/null || true; } | sed -n -E 's/^Zforge-Ticket-Sig: ([0-9a-f]{64})$/\1/p' | tail -1
}
# Also the code facts: TIP_CODE (CODE SIG of the remote tip) and CODE_OK=yes iff the newest Zforge-Verified-Code
# trailer on the branch equals it (this exact code passed a trusted verify-stage test run). And the ticket: TICKET_SNAP
# (the snapshot's signature) and TICKET_CHANGED_AT (the issue's updatedAt when the live ticket the ticket step read,
# ZFORGE_TICKET_SIG, differs from the snapshot).
evidence_times() {
  local own
  SPEC_AT=""
  PLAN_AT=""
  SPEC_SENT=""
  PLAN_SENT=""
  TIP_CODE=""
  CODE_OK=no
  VERIFIED_AT=""
  TICKET_SNAP=""
  TICKET_DIFF=""
  TICKET_CHANGED_AT=""
  CI_COMMITS=""
  CI_ROUNDS=0
  TIP_SHA=""
  ROAD_STOP=""
  ROAD_ARGS=(--road-planned no)
  fresh_repo
  own="$(own_sha)" || return 1
  if [ -n "$own" ]; then
    fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip" || return 1
    TIP_SHA="$(fgit rev-parse refs/remotes/tip)" || return 1
    base_full || return 1
    TICKET_SNAP="$(ticket_snap)"
    if [ -n "$TICKET_SNAP" ] && [[ "${ZFORGE_TICKET_SIG:-}" =~ ^[0-9a-f]{64}$ ]] && [ "$TICKET_SNAP" != "$ZFORGE_TICKET_SIG" ]; then TICKET_DIFF=1; fi
    spec_plan_ok || { stopped "the spec or the plan on the branch cannot be read" "replace the file with a regular one on \`zforge/$ID\`, push, then comment \`/zforge\`." "\`spec.md\` or \`plan.md\` on the branch is a symlink, not a regular file, or larger than 5 MiB. [run log]($RUN_URL)"; return 1; }
    # What an approval must be later than (I1 for the ticket record): commit dates on this change's own commits (--not
    # BASE_SHA, M1) and when the text reached GitHub. Unknown: exit, as a caller may have errexit off.
    local at
    if ! at="$(tcli doc-times --change "$ID" --tip "$TIP_SHA" --base "$BASE_SHA" --git-dir "$FR")"; then
      stopped "GitHub did not say when the text of zforge/$ID reached it" "$(try_again)" "No approval can be checked and no label was changed. [run log]($RUN_URL)"
      exit 1
    fi
    IFS=, read -r TICKET_CHANGED_AT SPEC_SENT PLAN_SENT SPEC_AT PLAN_AT <<< "$at"
    TIP_CODE="$(code_sig refs/remotes/tip)" || return 1
    if ! road_read; then
      stopped "the records of the short road on zforge/$ID could not be read" "$(try_again)" "No agent was run. [run log]($RUN_URL)"
      exit 1
    fi
    if [ "$(verified_trailer refs/remotes/tip)" = "$TIP_CODE" ]; then
      CODE_OK=yes
      VERIFIED_AT="$(verified_since "$TIP_CODE")"
    fi
    # A turn of the merge line with changed code (NEEDS_VERIFY): only this job's own verification counts.
    if [ -n "${NEEDS_VERIFY:-}" ] && [ "$TIP_CODE" != "${OWN_VERIFIED:-}" ]; then CODE_OK=no; VERIFIED_AT=""; fi
    review_commits
    # The client's CI (ZFORGE_CI=1): the commits whose checks count, and the fix rounds spent.
    if [ "${ZFORGE_CI:-}" = 1 ] && [ "$CODE_OK" = yes ]; then
      ci_commits
      ci_rounds
    fi
  fi
}
# The client's CI: CI_COMMITS (comma-separated, newest first, at most 50): the first-parent commits of the remote tip that
# carry the tip's CODE SIG, up to the first commit with other code. So an evidence-only zforge commit, or a person's empty
# commit that starts the client's CI, keeps the checks of the code they were made for. A commit zforge made (a Zforge-*
# trailer, or a subject starting "zforge: " or "format: ") is listed as <sha>:f: its green run never clears a failure, only
# a report on a commit without that marker does (src/checks/state.ts). The marker is read from the message, so a commit
# the builder agent pushes itself (no trailer) counts as ordinary.
ci_commits() {
  local c s m first list=""
  CI_COMMITS=""
  while IFS= read -r c; do
    [[ "$c" =~ ^[0-9a-f]{40}$ ]] || continue
    s="$(code_sig "$c")" || break
    [ "$s" = "$TIP_CODE" ] || break
    m="$(fgit log -1 --format=%B "$c" 2> /dev/null || true)"
    IFS= read -r first <<< "$m" || true
    if printf '%s
' "$m" | grep -Eq '^Zforge-[A-Za-z-]+: ' || [[ "$first" =~ ^(zforge|format):  ]]; then c="$c:f"; fi
    list="$list,$c"
  done < <(fgit rev-list --first-parent --max-count=50 refs/remotes/tip --not "$BASE_SHA" 2> /dev/null || true)
  CI_COMMITS="${list#,}"
}
# CI_ROUNDS: the Zforge-Ci-Fix claims on this change's own commits (every claim counts, also two for one code; a round that
# ran on the current code and left it unchanged makes it 2, see below). In local mode no round is automatic: 2 means the rounds are used up, so the stage is await-ci and /zforge fix runs the round.
ci_rounds() {
  CI_ROUNDS="$(own_log refs/remotes/tip --not "$BASE_SHA" 2> /dev/null | grep -Ec '^Zforge-Ci-Fix: [0-9a-f]{64}$' || true)"
  [[ "$CI_ROUNDS" =~ ^[0-9]{1,6}$ ]] || CI_ROUNDS=2
  # A claim whose run stopped at a usage limit does not count (limit_free names it).
  local freed c
  freed="$(own_log refs/remotes/tip --not "$BASE_SHA" 2> /dev/null | sed -n -E 's/^Zforge-Usage-Limit: ci-fix ([0-9a-f]{40})$/\1/p' | sort -u | tr '\n' ' ' || true)"
  for c in $freed; do
    if [ "$CI_ROUNDS" -gt 0 ] && fgit log -1 --format=%B "$c" 2> /dev/null | grep -Eq '^Zforge-Ci-Fix: [0-9a-f]{64}$'; then CI_ROUNDS=$((CI_ROUNDS - 1)); fi
  done
  if [ "$CI_ROUNDS" -gt 99 ]; then CI_ROUNDS=99; fi
  # A round that ran on this very code and left it unchanged is not repeated by the next event. Its proof is the builder's
  # evidence commit after the claim (the first "ai-fix" one; later ones belong to later runs) with the same code. A claim
  # without one never got its builder run or its evidence, also when other commits came after it: that round is retried.
  # With another claim between them, that evidence is the later claim's, which is judged by its own pass. With the claim
  # of a /zforge fix between them (its trusted Command-Handled line), it is that command's run, not this claim's.
  local hit
  if [[ "$TIP_CODE" =~ ^[0-9a-f]{64}$ ]]; then
    while IFS= read -r hit; do
      [ -n "$hit" ] || continue
      [[ " $freed " != *" $hit "* ]] || continue
      c=""
      IFS= read -r c < <(fgit log --topo-order --reverse --format=%H --grep="^zforge: evidence for $ID (ai-fix)\$" "$hit..refs/remotes/tip" --not "$BASE_SHA" 2> /dev/null || true) || true
      [ -n "$c" ] && [ -z "$(fgit log -E --format=%H --grep='^Zforge-Ci-Fix: [0-9a-f]{64}$' --grep='^Zforge-Command-Handled: fix [1-9][0-9]*$' "$hit..$c" --not "$BASE_SHA" 2> /dev/null || true)" ] || continue
      if [ "$(code_sig "$c")" = "$TIP_CODE" ]; then CI_ROUNDS=2; break; fi
    done < <(fgit log --format=%H --grep="^Zforge-Ci-Fix: $TIP_CODE\$" refs/remotes/tip --not "$BASE_SHA" 2> /dev/null || true)
  fi
  if [ -n "${LOCAL_MODE:-}" ]; then CI_ROUNDS=2; fi
}
# High tier: the commits PR reviews were made on (REST commit_id) whose CODE SIG equals TIP_CODE, comma-separated in
# REVIEW_COMMITS (facts --review-commits). A commit is read from the fresh repo (fetched by SHA when it is not on the
# branch, so it is authenticated by its hash); an unfetchable commit or a review without commit_id does not count.
# Evidence-only commits after the review keep the CODE SIG, so they do not invalidate it.
review_commits() {
  local json c s
  REVIEW_COMMITS=""
  [ -n "$PR" ] || return 0
  if ! json="$(gh api "repos/$GITHUB_REPOSITORY/pulls/$PR/reviews" --paginate --slurp)"; then
    echo "::warning::could not read the pull request reviews; no review approval counts"
    return 0
  fi
  while IFS= read -r c; do
    [[ "$c" =~ ^[0-9a-f]{40}$ ]] || continue
    if ! fgit cat-file -e "$c^{commit}" 2> /dev/null; then
      fgit fetch -q --no-tags "$ORIGIN_URL" "$c" 2> /dev/null || continue
    fi
    s="$(code_sig "$c")" || continue
    if [ "$s" = "$TIP_CODE" ]; then REVIEW_COMMITS="$REVIEW_COMMITS,$c"; fi
  done < <(printf '%s' "$json" | node -e 'let p;try{p=JSON.parse(require("fs").readFileSync(0,"utf8"))}catch{p=[]}const s=new Set();for(const r of [p].flat(2))if(r&&typeof r.commit_id==="string")s.add(r.commit_id);process.stdout.write([...s].join("\n")+"\n")')
  REVIEW_COMMITS="${REVIEW_COMMITS#,}"
}
# Trusted run facts for the current iteration. Sets FACTS.
compute_facts() {
  local args=(--change "$ID" --tier "$TIER" --config "$ZFORGE_CONFIG" --code-verified "$CODE_OK" --repo "$GITHUB_REPOSITORY")
  if [ -n "$PR" ]; then args+=(--pr "$PR" --review-commits "$REVIEW_COMMITS"); fi
  args+=("${ROAD_ARGS[@]}")
  if [ -n "$ISSUE" ]; then args+=(--issue "$ISSUE"); fi
  # The client's CI: without commits the CI fact is unknown (never green).
  if [ "${ZFORGE_CI:-}" = 1 ] && [ -n "$PR" ] && [ -n "${CI_COMMITS:-}" ]; then args+=(--ci-commits "$CI_COMMITS" --ci-rounds "${CI_ROUNDS:-0}" --ci-waited "${CI_WAITED:-no}"); fi
  if [ -n "$SPEC_AT" ]; then args+=(--spec-written-at "$SPEC_AT"); fi
  if [ -n "$PLAN_AT" ]; then args+=(--plan-written-at "$PLAN_AT"); fi
  if [ -n "$SPEC_SENT" ]; then args+=(--spec-updated-at "$SPEC_SENT"); fi
  if [ -n "$PLAN_SENT" ]; then args+=(--plan-updated-at "$PLAN_SENT"); fi
  # Without a verification time no deploy approval counts (facts sets no deployUpdatedAt; fail closed).
  if [ -n "${VERIFIED_AT:-}" ]; then args+=(--code-verified-at "$VERIFIED_AT"); fi
  if [ -n "${TICKET_CHANGED_AT:-}" ]; then args+=(--ticket-changed-at "$TICKET_CHANGED_AT"); fi
  # The tip's CODE SIG: an AI review record counts only for the code it reviewed (AI review on: FX_AI).
  # Without --code nothing counts as reviewed: so a review this job still owes (NEEDS_REVIEW) runs, over the whole change.
  if [ -n "$FX_AI" ] && [[ "$TIP_CODE" =~ ^[0-9a-f]{64}$ ]] && { [ -z "${NEEDS_REVIEW:-}" ] || [ "$TIP_CODE" = "${OWN_REVIEWED:-}" ]; }; then args+=(--code "$TIP_CODE"); fi
  # The branch for what a person accepted (stillAccepted); fetched again when a push since emptied the fresh repo.
  if [ -n "$FX_AI" ] && [ -n "${TIP_SHA:-}" ]; then
    fgit cat-file -e "$TIP_SHA^{commit}" 2> /dev/null || { base_full && fgit fetch -q --no-tags "$ORIGIN_URL" "$TIP_SHA"; } 2> /dev/null || true
    args+=(--git-dir "$FR" --tip "$TIP_SHA")
  fi
  FACTS="$(tcli facts "${args[@]}")" || { facts_failed; exit 1; }
  ZFORGE_ROAD="$(node -e 'const r=JSON.parse(process.argv[1]).road?.road;process.stdout.write(["short","over","full"].includes(r)?r:"normal")' "$FACTS")" || exit 1
  export ZFORGE_ROAD
}
# EVIDENCE PERSISTENCE (the only way trusted evidence reaches the remote). In a fresh authenticated repo: start
# from the remote zforge/<id> tip (or BASE_SHA when the branch does not exist), add every flat regular file of the
# WORKSPACE evidence folder (no symlinks, no subdirectories, names matching the evidence-name rule, at most 5 MiB
# each) via hash-object + update-index, write the tree and, when it differs (or a file changed since $2, the pre-run
# tip), commit it as zforge-bot with the real current date and push with a lease on the observed tip. The
# workspace branch is then moved (mixed reset: work tree untouched) to the pushed commit, so the agent's next
# next push of the PR branch fast-forwards. Each persisted file is also staged for the evidence artifact.
FLAT_RE='^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$'
# A local change: the member pushes evidence while this job works. EV_AT is the commit the workspace's evidence was
# read from (empty: not a local change). Before a persist, each file this job did not change takes what commit $1 (in
# $FR) holds, so no older cost.json, review.md, ... is written over a newer one. What only CI writes is never taken.
ev_follow() {
  local to="$1" list f was have rec
  [ -n "$EV_AT" ] || return 0
  fgit cat-file -e "$EV_AT^{commit}" 2> /dev/null || fgit fetch -q --no-tags "$ORIGIN_URL" "$EV_AT" || return 1
  list="$(fgit ls-tree --name-only "$EV_AT" -- "$EV/" && fgit ls-tree --name-only "$to" -- "$EV/")" || return 1
  while IFS= read -r f; do
    case "${f##*/}" in ticket.md | baseline.json | network.json | ai-review*.json | test-output.txt | test-result.json | deploy.json) continue ;; esac
    was="$(fgit rev-parse -q --verify "$EV_AT:$f" || true)"
    have=""
    [ ! -f "$f" ] || have="$(fgit hash-object --no-filters --stdin < "$f")" || return 1
    [ "$have" = "$was" ] || continue
    rec="$(fgit ls-tree "$to" -- "$f")" || return 1
    case "$rec" in
      "") rm -f -- "$f" ;;
      "100644 blob "*) rm -f -- "$f" && fgit cat-file blob "$to:$f" > "$f" || return 1 ;;
    esac
  done <<< "$list"
  EV_AT="$to"
}
persist_evidence() {
  local stage="$1" ref="$2" tip base idx tree commit f name blob old changed="" art msg n bsig vcode now road=""
  # The record that the change was built on the short road: without it the change would read as one that still needs a
  # plan, and would never be measured. Every commit that holds a result of zforge's own tests carries it (verify too: an
  # agent can push a test result of its own, which would count as built).
  case "$stage" in build | verify) [ "$ZFORGE_ROAD" != short ] || [ -z "$TESTS_RAN" ] || road="Zforge-Road: short" ;; esac
  # A symlinked evidence folder (or zforge-evidence) is refused: its files would come from elsewhere.
  if [ -L zforge-evidence ] || [ -L "$EV" ]; then
    echo "::error::the evidence folder is a symlink"
    return 1
  fi
  PERSIST_CREATED=""
  PERSIST_LEASE_FAIL=""
  PERSIST_NET_FAIL=""
  # A missing evidence folder fails: the run must not end with remote changes that no trusted commit covers.
  if [ ! -d "$EV" ]; then
    echo "::error::the evidence folder is missing"
    return 1
  fi
  fresh_repo
  # A retry after a push whose fate is unknown may meet the same outage: that is one more attempt, not the end.
  if ! tip="$(own_sha)"; then
    [ -z "${PERSIST_SENT#-}" ] || PERSIST_NET_FAIL=1
    return 1
  fi
  if [ -n "$tip" ]; then
    fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip" || return 1
    [ "$(fgit rev-parse refs/remotes/tip)" = "$tip" ] || return 1
    # The commit an earlier attempt of this loop pushed is the tip: it landed, and only the answer was lost.
    if [ "$tip" = "${PERSIST_SENT#-}" ]; then
      persist_landed "$tip"
      return
    fi
    # BASE_SHA's history: the trailer scans read only this change's own commits (M1).
    base_full || return 1
    base="$tip"
    settled_record "$base" || return 1
    ev_follow "$base" || return 1
  else
    fetch_base || return 1
    base="$BASE_SHA"
  fi
  local lost=""
  if [ -z "$ref" ]; then ref="$base"; fi
  # A pre-run tip that cannot be fetched leaves no range to check for forged trailers (below).
  fgit cat-file -e "$ref^{commit}" 2> /dev/null || fgit fetch -q --no-tags "$ORIGIN_URL" "$ref" 2> /dev/null || { ref="$base"; lost=1; }
  # The Zforge-Verified-Code trailer (the durable verification record): verify records TESTED_SIG only when its
  # trusted tests passed on a work tree whose code equals the code persisted here; build never records (review.md is
  # produced at verify), nor does a solved merge (resolve); every other stage carries the pre-run record forward only while the code is unchanged.
  bsig="$(code_sig "$base")" || return 1
  case "$stage" in
    verify)
      vcode=none
      if [ -n "$TESTED_SIG" ] && [ "$TESTED_SIG" = "$bsig" ]; then vcode="$bsig"; fi
      ;;
    build | resolve) vcode=none ;;
    *)
      vcode="$(verified_trailer "$ref")"
      [ "$vcode" = "$bsig" ] || vcode=none
      ;;
  esac
  # Only the trusted persist commits carry a Zforge-Verified-Code line. One on any commit pushed since the pre-run tip
  # (ref..base: the agent's pushes, or a push that raced this run) is a forgery, possibly backdated to make an earlier
  # deploy approval count (verified_since): this commit then records none, in every stage, so the forged line never
  # starts or extends a verified run; the next run verifies again on top. An unreadable range, or a pre-run tip that
  # cannot be fetched, counts as forged.
  PERSIST_FORGED=""
  PERSIST_HANDLED=""
  if [ -n "$lost" ]; then
    PERSIST_FORGED=1
    vcode=none
  elif [ "$ref" != "$base" ]; then
    # While conflicts are solved, the commits under the marker merge are zforge's own (a renaming among them). Without
    # the marker the range cannot be read. A settle commit's "none" is no forgery. It takes trust away: only a verify run,
    # whose own tests decide, records then.
    [ -z "${RESOLVING:-}" ] || resolve_marker || true
    if ! n="$(fgit log --format=%B "$ref..$base" --not "$BASE_SHA" ${RESOLVING:+"$RESOLVE_AT"})"; then
      PERSIST_FORGED=1
      vcode=none
    elif grep -q '^Zforge-Verified-Code' <<< "$n"; then
      if ! settle_only "$ref" "$base" ${RESOLVING:+"$RESOLVE_AT"}; then PERSIST_FORGED=1 vcode=none; elif [ "$stage" != verify ]; then vcode=none; fi
    fi
    # I2: a commit pushed during an agent run that carries a Zforge-Command-Handled, -Ticket-Sig, -Usage-Limit, -Fix-Unanswered or -Fix-Answer line (only
    # zforge writes them; zforge run refuses them too) fails the persist, and the run is rewound.
    if [ -z "${LOCAL_MODE:-}" ] && grep -Eq '^Zforge-(Command-Handled|Ticket-Sig|Usage-Limit|Fix-Unanswered|Fix-Answer|Road|Deploy-Began|Renumbered):' <<< "${n:-}"; then
      echo "::error::a commit pushed during the run carries a Zforge-Command-Handled, Zforge-Ticket-Sig, Zforge-Usage-Limit, Zforge-Fix-Unanswered, Zforge-Fix-Answer, Zforge-Road, Zforge-Deploy-Began or Zforge-Renumbered line"
      PERSIST_HANDLED=1
      return 1
    fi
  fi
  idx="$(mktemp -d "$RUNNER_TEMP/idx.XXXXXX")/index"
  art="$RUNNER_TEMP/zforge-evidence-artifact/$ID"
  mkdir -p "$art"
  GIT_INDEX_FILE="$idx" fgit read-tree "$base" || return 1
  for f in "$EV"/*; do
    name="${f##*/}"
    if [ ! -e "$f" ] && [ ! -L "$f" ]; then continue; fi
    if ! [[ "$name" =~ $FLAT_RE ]] || [[ "$name" == *. ]] || [[ "$name" == *..* ]]; then
      echo "::warning::evidence file skipped (invalid name)"
      continue
    fi
    # spec.md and plan.md are approval-gated: one that cannot be persisted fails the persist (never skipped).
    if [ "$name" = spec.md ] || [ "$name" = plan.md ]; then
      if [ -L "$f" ]; then echo "::error::evidence $name is a symlink"; return 1; fi
      if [ ! -f "$f" ]; then echo "::error::evidence $name is not a regular file"; return 1; fi
      if [ "$(stat -c %s -- "$f")" -gt 5242880 ]; then echo "::error::evidence $name is larger than 5 MiB"; return 1; fi
    fi
    if [ -L "$f" ] || [ ! -f "$f" ]; then
      echo "::warning::evidence $name skipped (not a regular file)"
      continue
    fi
    if { [ "$name" = test-output.txt ] || [ "$name" = test-result.json ]; } && [ -z "$TESTS_RAN" ]; then
      echo "::notice::evidence $name not persisted (only a trusted test run's result is)"
      continue
    fi
    if [ "$(stat -c %s -- "$f")" -gt 5242880 ]; then
      echo "::warning::evidence $name skipped (larger than 5 MiB)"
      continue
    fi
    blob="$(fgit hash-object -w --no-filters --stdin < "$f")" || return 1
    GIT_INDEX_FILE="$idx" fgit update-index --add --cacheinfo "100644,$blob,$EV/$name" || return 1
    cp -- "$f" "$art/$name" || true
    old="$(fgit rev-parse -q --verify "$ref:$EV/$name" 2> /dev/null || true)"
    if [ "$old" != "$blob" ]; then changed="$changed $name"; fi
  done
  # The trusted records come only from the workspace, where only trusted steps write them (records_restore): one missing
  # there (or not a regular file) is removed, so a copy an agent pushed never stays on the branch.
  for n in "${TRUSTED_RECORDS[@]}"; do
    if [ ! -f "$EV/$n" ] || [ -L "$EV/$n" ]; then GIT_INDEX_FILE="$idx" fgit update-index --force-remove -- "$EV/$n" || return 1; fi
  done
  if [ -n "$FX_AI" ]; then
    # A local fix's replies input, once review replies consumed it (local_review), leaves the branch.
    if [ ! -e "$EV/review-replies-input.json" ]; then GIT_INDEX_FILE="$idx" fgit update-index --force-remove -- "$EV/review-replies-input.json" || return 1; fi
    # So is its empty-fix marker (review-fix-empty.json): consumed by review_fix_noop in local_review.
    if [ ! -e "$EV/review-fix-empty.json" ]; then GIT_INDEX_FILE="$idx" fgit update-index --force-remove -- "$EV/review-fix-empty.json" || return 1; fi
  fi
  # Evidence files changed ON THE REMOTE since the pre-run tip (agent pushes, skipped files included) are named in
  # the trailer too, so their trusted time is this commit's real date whatever date the agent's commit carries.
  while IFS= read -r n; do
    n="${n#"$EV/"}"
    [ -n "$n" ] || continue
    case " $changed " in *" $n "*) ;; *) changed="$changed $n" ;; esac
  done < <(fgit diff --name-only "$ref" "$base" -- "$EV/" | { grep -E "^$EV/[^/]+$" || true; })
  # Without the pre-run tip a change to spec.md or plan.md cannot be seen: both are named, so their approvals go stale.
  if [ -n "$lost" ]; then
    for n in spec.md plan.md; do
      case " $changed " in *" $n "*) ;; *) changed="$changed $n" ;; esac
    done
  fi
  tree="$(GIT_INDEX_FILE="$idx" fgit write-tree)" || return 1
  # Nothing to persist AND the remote did not move since the pre-run tip: no commit. When the remote moved (agent
  # pushes), a trusted commit is always created on top, so the pushed range is covered with the real date.
  PERSIST_VCODE="$vcode"
  PERSIST_CODE="$bsig"
  if [ -z "$road" ] && [ "$tree" = "$(fgit rev-parse "$base^{tree}")" ] && [ -z "$changed" ] && [ "$base" = "$ref" ] && [ "$(verified_trailer "$base")" = "$vcode" ]; then
    PERSISTED="$base"
    return 0
  fi
  msg="zforge: evidence for $ID ($stage)"$'\n'
  if [ -n "$changed" ]; then msg="$msg"$'\n'"Zforge-Evidence-Changed:$changed"; fi
  msg="$msg"$'\n'"Zforge-Verified-Code: $vcode"
  # The ticket snapshot's signature is carried by every persist commit, so a line an agent pushed never stands newest.
  if [[ "${TICKET_SNAP:-}" =~ ^[0-9a-f]{64}$ ]]; then msg="$msg"$'\n'"Zforge-Ticket-Sig: $TICKET_SNAP"; fi
  [ -z "$road" ] || msg="$msg"$'\n'"$road"
  PERSIST_VCODE="$vcode"
  commit="$(printf '%s
' "$msg" | GIT_AUTHOR_NAME=zforge-bot GIT_AUTHOR_EMAIL=zforge-bot@zforge.invalid     GIT_COMMITTER_NAME=zforge-bot GIT_COMMITTER_EMAIL=zforge-bot@zforge.invalid fgit commit-tree "$tree" -p "$base")" || return 1
  if ! fgit push -q --force-with-lease="refs/heads/zforge/$ID:$tip" "$ORIGIN_URL" "$commit:refs/heads/zforge/$ID"; then
    # Cut off: the push may have landed all the same (its own commit is the tip). Not landed: the caller tries again.
    # Unread: the next attempt finds out (PERSIST_SENT, kept only inside a caller's loop).
    [ -z "${PERSIST_SENT:-}" ] || PERSIST_SENT="$commit"
    now="$(own_sha)" || now="$tip"
    if [ "$now" != "$commit" ]; then
      if [ "$now" = "$tip" ]; then PERSIST_NET_FAIL=1; else PERSIST_LEASE_FAIL=1; fi
      return 1
    fi
  fi
  persist_landed "$commit"
}
# The trusted commit $1 (in $FR) is on the remote.
persist_landed() {
  [ -z "$EV_AT" ] || EV_AT="$1"
  # Its records are settled ones: an older settle commit has nothing to say about them.
  SETTLE_SINCE="$1"
  PERSISTED="$1"
  PERSIST_CREATED="$1"
  tgit fetch -q --no-tags "$FR" "$1" || return 1
  tgit update-ref "refs/remotes/origin/zforge/$ID" "$1" || return 1
  tgit reset -q --mixed "$1" || return 1
}
# The work tree's code (everything outside zforge-evidence/) equals commit $1 (in $FR): every tracked file re-hashed
# with a fresh index and no untracked, non-ignored file. Ignored files (dependencies, build output) are not compared.
worktree_code_is() {
  local idx
  idx="$(mktemp -d "$RUNNER_TEMP/idx.XXXXXX")/index"
  GIT_INDEX_FILE="$idx" fgit read-tree "$1" || return 1
  GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit update-index -q --refresh > /dev/null || true
  GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit diff-files --quiet -- . ':(exclude)zforge-evidence' || return 1
  [ -z "$(GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit ls-files --others --exclude-standard -- . ':(exclude)zforge-evidence')" ]
}
# I-2: right before the trusted tests of a build or verify run the work tree is brought to the PUSHED code: tracked
# files outside zforge-evidence/ are written from the authenticated remote tip and untracked, non-ignored files
# outside it are removed; ignored files (installed dependencies) and the evidence folder (the run's unpersisted
# records) stay. Sets DISCARDED (the names that were discarded, at most 20); returns 1 when it could not.
sync_to_pushed() {
  local idx list
  DISCARDED=""
  fetch_tip || return 1
  idx="$(mktemp -d "$RUNNER_TEMP/idx.XXXXXX")/index"
  GIT_INDEX_FILE="$idx" fgit read-tree "$RTIP" || return 1
  GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit update-index -q --refresh > /dev/null || true
  list="$({ GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit diff-files --name-only -- . ':(exclude)zforge-evidence'     && GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit ls-files --others --exclude-standard --directory -- . ':(exclude)zforge-evidence'; } | awk 'NR <= 20' | tr '\n' ' ')" || return 1
  [ -n "$list" ] || return 0
  DISCARDED="${list//[^A-Za-z0-9._/ -]/?}"
  GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit clean -fdq -- . ':(exclude)zforge-evidence' || return 1
  GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit ls-files -z -- . ':(exclude)zforge-evidence'     | GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit checkout-index -f -q -z --stdin || return 1
}
# 0 iff the remote tip (RTIP, from sync_to_pushed) changes something outside zforge-evidence/ since the default
# branch. Anything that cannot be compared counts as no code.
branch_has_code() {
  local rc=0
  [ -n "$RTIP" ] || return 1
  # Before the first build the branch is never merged with the default branch, so BASE_SHA can be missing from the fresh repo.
  # The fresh repo holds only zforge/<id>: when the default branch moved ahead and was never merged in, BASE_SHA is
  # not there and the three-dot diff (which needs the merge base) would fail with 128.
  base_full || return 1
  fgit diff --quiet "$BASE_SHA...$RTIP" -- . ':(exclude)zforge-evidence' > /dev/null 2>&1 || rc=$?
  [ "$rc" -eq 1 ]
}
# Right before the trusted test run of a verify stage: TESTED_SIG := CODE SIG of the remote tip when the work tree's
# code equals it (no tested-but-unpushed and no pushed-but-untested code); empty otherwise (nothing is recorded).
tested_code() {
  TESTED_SIG=""
  LINKS_BAD=""
  fetch_tip || { echo "::warning::cannot read the remote tip; the verification is not recorded"; return 0; }
  if ! worktree_code_is "$RTIP"; then
    echo "::warning::the tested work tree differs from the code on the remote branch (uncommitted, unpushed or unpulled code); the verification is not recorded"
    return 0
  fi
  # A symlink into zforge-evidence/ (or inside it) would let verified code reach content outside the signature's
  # reach or a record file: such a tree is never recorded as verified (LINKS_BAD names them for the PR comment).
  LINKS_BAD="$(ev_links "$RTIP")"
  if [ -n "$LINKS_BAD" ]; then
    echo "::warning::symlinks into or inside zforge-evidence/: $LINKS_BAD; the verification is not recorded"
    return 0
  fi
  TESTED_SIG="$(code_sig "$RTIP")" || TESTED_SIG=""
}
# Trusted test run (stack.testCommand, then stack.buildCommand): the agent's test files are removed first, so a
# missing result can never leave a forged one behind; if run-tests writes no result, a FAILED record is written.
# Sets TESTS_RAN=1 (persist_evidence persists test-output.txt / test-result.json only then). 0 iff the tests passed.
# EVIDENCE HIDING (I-1). The CODE SIG excludes zforge-evidence/, so content there can change after verification and
# after the high-tier review. Untrusted code run by trusted steps (the trusted tests, the deploy command, the install)
# must therefore never read it: the whole zforge-evidence/ folder (every change id, every subfolder) is moved out of
# the work tree into a fresh directory under RUNNER_TEMP with mode 000 for the duration, so a path, a require() or a
# symlink into it fails. Whatever appears at zforge-evidence/ meanwhile is discarded when it is put back. The CLI
# writes its own outputs into OUT_DIR (a fresh directory created right before the call, never populated from branch
# content); the trusted shell copies them into the evidence folder afterwards. Same-UID limit: code that deliberately
# chmods and searches RUNNER_TEMP, or reads the git objects in .git, can still find branch content (documented).
EV_HOLD=""
# EV_HOLD is set only once the move succeeded (or there was nothing to move), so a failed hide never makes
# unhide_evidence (or the EXIT trap) remove the live evidence folder.
hide_evidence() {
  local h
  h="$(mktemp -d "$RUNNER_TEMP/evhold.XXXXXX")" || return 1
  if [ -e zforge-evidence ] || [ -L zforge-evidence ]; then
    if ! mv -T -- zforge-evidence "$h/fe"; then
      rmdir -- "$h" 2> /dev/null || true
      return 1
    fi
  fi
  EV_HOLD="$h"
  chmod 000 "$EV_HOLD"
}
unhide_evidence() {
  [ -n "$EV_HOLD" ] || return 0
  chmod 700 "$EV_HOLD" || return 1
  # Whatever untrusted code created at zforge-evidence/ meanwhile must go; if it cannot be removed (e.g. made
  # read-only), fail closed: it must never become the evidence folder (and mv -T never nests into it).
  rm -rf -- zforge-evidence 2> /dev/null || true
  if [ -e zforge-evidence ] || [ -L zforge-evidence ]; then
    echo "::error::could not remove the zforge-evidence/ that untrusted code created while the evidence folder was hidden; failing closed"
    return 1
  fi
  if [ -e "$EV_HOLD/fe" ] || [ -L "$EV_HOLD/fe" ]; then mv -T -- "$EV_HOLD/fe" zforge-evidence || return 1; fi
  rmdir -- "$EV_HOLD" || true
  EV_HOLD=""
}
# A fresh evidence root for the CLI's own outputs: <dir>/<id>/ with a meta.json written here (never branch content).
# Sets OUT_DIR.
out_dir() {
  OUT_DIR="$(mktemp -d "$RUNNER_TEMP/evout.XXXXXX")" || return 1
  mkdir -- "$OUT_DIR/$ID" || return 1
  printf '{"tier":"%s"}
' "${TIER:-low}" > "$OUT_DIR/$ID/meta.json"
}
# Copy the named CLI outputs (regular files only) from OUT_DIR into the evidence folder.
take_outputs() {
  local n
  for n in "$@"; do
    rm -f -- "$EV/$n"
    if [ -f "$OUT_DIR/$ID/$n" ] && [ ! -L "$OUT_DIR/$ID/$n" ]; then cp -- "$OUT_DIR/$ID/$n" "$EV/$n" || return 1; fi
  done
}
# trusted_tests baseline: the same run, recorded as baseline.json only (run-tests --baseline); TESTS_RAN is left alone.
# trusted_tests install: stack.installCommand again (C3, after an update merge), the same way, recording nothing.
trusted_tests() {
  local rc=0 outs=(test-output.txt test-result.json) flag=() phase=tests
  if [ "${1:-}" = baseline ]; then outs=(baseline.json) flag=(--baseline) phase=baseline; elif [ "${1:-}" = install ]; then outs=() flag=(--install) phase=deps; else TESTS_RAN=""; fi
  if [ -L zforge-evidence ] || [ -L "$EV" ] || [ ! -d "$EV" ]; then
    echo "::error::the evidence folder is missing or a symlink; no trusted test run"
    return 1
  fi
  rm -f -- "${outs[@]/#/$EV/}"
  # The code the tests run on, for the description: only when the work tree holds the code of the branch's tip.
  local code=() sig
  if [ "$phase" = tests ] && [ -z "${SYNC_FAILED:-}" ]; then
    sig="$(FR=""; trap - EXIT; { fetch_tip && worktree_code_is "$RTIP" && code_sig "$RTIP"; } 2> /dev/null || true; rm -rf -- "${FR:-/nonexistent}")"
    [[ ! "$sig" =~ ^[0-9a-f]{64}$ ]] || code=(--code "$sig")
  fi
  out_dir || return 1
  if ! hide_evidence; then
    echo "::error::could not hide the evidence folder; no trusted test run"
    # Only when the move happened (EV_HOLD set) is there anything to put back; the live folder is never removed.
    unhide_evidence || exit 1
    return 1
  fi
  rf_snap
  # With the network limit on: this kind of run's list, the tree to zforge-code, the self-check (net_begin stops the step
  # when any of them fails); NET_ARGS makes run-tests start the client's command as that account.
  net_begin "$phase"
  # The values removed from the test run must still be masked in what it saves: run-tests reads them from a pipe on
  # fd 3 (never argv, a file or its env). The loop runs before the unset; printf is a builtin. A plain pipeline, not
  # <(...), which would leave a second descriptor on the pipe open in the test processes.
  for _zforge_n in GH_TOKEN GITHUB_TOKEN ${UNSET_FOR_TESTS:-}; do printf '%s\0' "${!_zforge_n:-}"; done |
    ( unset GH_TOKEN GITHUB_TOKEN ${UNSET_FOR_TESTS:-}; tcli run-tests "${flag[@]}" "${code[@]}" "${NET_ARGS[@]}" --change "$ID" --evidence-dir "$OUT_DIR" --config "$ZFORGE_CONFIG" --redact-fd 3 3<&0 < /dev/null ) || rc=1
  net_end
  tools_dirty
  rf_restore || true
  # Fatal (not a test failure): the evidence folder is not the real one, so nothing may be persisted from it.
  unhide_evidence || { echo "::error::could not put the evidence folder back"; exit 1; }
  net_report "${STAGE:-run}" "$phase" proxy
  take_outputs "${outs[@]}" || return 1
  if [ -n "${flag[*]}" ]; then return "$rc"; fi
  if [ -L "$EV/test-result.json" ] || [ ! -f "$EV/test-result.json" ] || [ -L "$EV/test-output.txt" ] || [ ! -f "$EV/test-output.txt" ]; then
    rm -f -- "$EV/test-output.txt" "$EV/test-result.json"
    printf 'the trusted test run produced no result\n' > "$EV/test-output.txt"
    printf '{"command":"run-tests","exitCode":-1,"error":"the trusted test run produced no result"}\n' > "$EV/test-result.json"
    rc=1
  fi
  TESTS_RAN=1
  return "$rc"
}
# Fetch the remote zforge/<id> tip into a fresh repo. Sets RTIP.
fetch_tip() {
  RTIP=""
  fresh_repo
  RTIP="$(own_sha)" || return 1
  [ -n "$RTIP" ] || return 1
  fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip" || return 1
  [ "$(fgit rev-parse refs/remotes/tip)" = "$RTIP" ] || return 1
  net_tip_ok "$RTIP" || { RTIP=""; return 1; }
}
# Work tree := the authenticated remote tip: every untracked and ignored file removed, every tracked file written
# from the fresh repo (never from the workspace object database), and the branch moved to the tip.
restore_tree() {
  local idx
  fetch_tip || return 1
  # Without an index every file is untracked, so the clean removes EVERYTHING outside .git (also files the agent
  # force-added to the index and ignored ones); the tracked files are then written from the fresh repo.
  rm -f -- "$GITDIR/index"
  tgit clean -ffdxq || return 1
  idx="$(mktemp -d "$RUNNER_TEMP/idx.XXXXXX")/index"
  GIT_INDEX_FILE="$idx" fgit read-tree "$RTIP" || return 1
  GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit checkout-index -a -f -q || return 1
  tgit fetch -q --no-tags "$FR" "$RTIP" || return 1
  tgit update-ref "refs/remotes/origin/zforge/$ID" "$RTIP" || return 1
  tgit reset -q --mixed "$RTIP" || return 1
}
# The protected paths of commit $1 (in $FR) equal BASE_SHA's. 1 when they differ or cannot be compared.
protected_as_default() {
  fgit cat-file -e "$BASE_SHA^{commit}" 2> /dev/null || fetch_base || return 1
  fgit diff --quiet "$BASE_SHA" "$1" -- "${PROTECTED[@]}"
}
merge_default_stop() {
  stopped "protected files on \`zforge/$ID\` differ from \`$DEFAULT_BRANCH\`" "comment \`/zforge update\`. When \`$DEFAULT_BRANCH\` changed workflow files, run \`gh pr update-branch ${PR:-<pull request>}\` instead." "\`$DEFAULT_BRANCH\` changed these files after this branch was cut. Nothing was deployed. You can also merge \`$DEFAULT_BRANCH\` into \`zforge/$ID\` yourself. The merged code is verified again before it can deploy.

<details>
<summary>Which files are protected</summary>

\`zforge.yaml\`, \`CODEOWNERS\`, the folders \`.zforge\` and \`.claude\`, the GitHub workflows, the settings of npm and git, git's own folder \`.git\`, and others.

</details>"
}
# Deploy precondition (B): the remote tip descends from the VERIFIED tip with only evidence files changed since, its
# protected paths equal BASE_SHA's, HEAD is the remote tip, and the work tree equals the remote tip tree (every tracked file re-hashed with a fresh
# index; no untracked, non-ignored file). Sets DEPLOY_TIP.
deploy_tree_ok() {
  local idx outside links others=(--exclude-standard)
  # strict: no untracked file at all, ignored ones included (the restore step, before deps creates node_modules).
  if [ "${1:-}" = strict ]; then others=(); fi
  DEPLOY_TIP=""
  [[ "${ZFORGE_VERIFIED_TIP:-}" =~ ^[0-9a-f]{40}$ ]] || { echo "::error::no verified tip from predeploy"; return 1; }
  [[ "${ZFORGE_VERIFIED_CODE:-}" =~ ^[0-9a-f]{64}$ ]] || { echo "::error::no verified code signature from the run job"; return 1; }
  fetch_tip || { echo "::error::cannot read the remote tip"; return 1; }
  fgit merge-base --is-ancestor "$ZFORGE_VERIFIED_TIP" "$RTIP" 2> /dev/null || { echo "::error::the remote tip differs from the verified commit (not a descendant)"; return 1; }
  outside="$(fgit diff --name-only --no-renames "$ZFORGE_VERIFIED_TIP" "$RTIP" | { grep -v -E "^zforge-evidence/$ID/[^/]+\$" || true; })" || return 1
  if [ -n "$outside" ]; then
    echo "::error::the remote tip differs from the verified commit outside the evidence folder"
    return 1
  fi
  # The protected paths of the deployed tip must equal the default branch (BASE_SHA), whether or not an agent ran in
  # this job: a push after verification (e.g. .npmrc) is otherwise never compared with the trusted state.
  if ! protected_as_default "$RTIP"; then
    echo "::error::protected paths on the remote tip differ from the default branch"
    merge_default_stop
    return 1
  fi
  # The run job's verified CODE SIG (a job output, never read from agent-writable files) must be the deployed tip's.
  if [ "$(code_sig "$RTIP")" != "$ZFORGE_VERIFIED_CODE" ]; then
    echo "::error::the code on the remote tip is not the code the run job verified"
    return 1
  fi
  links="$(ev_links "$RTIP")"
  if [ -n "$links" ]; then
    echo "::error::the tree to deploy has symlinks into or inside zforge-evidence/: $links"
    stopped "a symlink in the code reaches into \`zforge-evidence/\`" "remove it and push again. The change is then verified again." "Code must not reach the folder of zforge's records, so nothing was deployed. It is a symlink that resolves into \`zforge-evidence/\`, or one inside it:

\`\`\`
${links//[\`~]/?}
\`\`\`"
    return 1
  fi
  [ "$(tgit rev-parse HEAD)" = "$RTIP" ] || { echo "::error::HEAD differs from the verified commit's remote tip"; return 1; }
  idx="$(mktemp -d "$RUNNER_TEMP/idx.XXXXXX")/index"
  GIT_INDEX_FILE="$idx" fgit read-tree "$RTIP" || return 1
  GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit update-index -q --refresh > /dev/null || true
  if ! GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit diff-files --quiet; then
    echo "::error::the work tree differs from the verified commit (uncommitted changes)"
    return 1
  fi
  if [ -n "$(GIT_INDEX_FILE="$idx" GIT_WORK_TREE="$WORKTREE" fgit ls-files --others "${others[@]}")" ]; then
    echo "::error::the work tree differs from the verified commit (untracked or ignored files)"
    return 1
  fi
  DEPLOY_TIP="$RTIP"
}
# The bytes of stopText (src/github/layout.ts): why (no final period), what to do, anything more. Sets STOP_BODY.
# Why and what to do are one line each: a value in them cannot leave the line or the box.
stop_text() {
  STOP_BODY="**zforge stopped: ${1//[$'\r\n']/ }.**"$'\n\n''> [!WARNING]'$'\n''> **What to do:** '"${2//[$'\r\n']/ }"
  [ -z "${3:-}" ] || STOP_BODY+=$'\n\n'"$3"
}
stopped() { stop_text "$@"; comment "$STOP_BODY"; }
# Only a comment on a pull request starts a run again; before there is one, the label does.
retry_how() {
  if [ -z "${PR:-}" ] && [ -n "${ISSUE:-}" ]; then printf '%s' 'to try again, remove the label `zforge` from this issue and add it again'
  else printf '%s' 'comment `/zforge` to try again'; fi
}
# The usual "what to do". retry_how is the part that fits any sentence.
try_again() {
  # Only a comment on the pull request starts a run; a failed /zforge command has its own comment (cmd_failed).
  if [ -n "${CMD:-}" ] && [ -z "${CI_FIX_RUN:-}" ]; then printf 'open the %s to see why.' "[run log]($RUN_URL)"
  # After a failed CI fix round with unchanged code, /zforge only ends at await-ci (ci_rounds).
  elif [ -n "${PR:-}" ] && [ -n "${CI_FIX_RUN:-}" ]; then printf 'comment `/zforge fix <what to do>` to try again. If it stops again, open the %s.' "[run log]($RUN_URL)"
  else printf '%s. If it stops again, open the %s.' "$(retry_how)" "[run log]($RUN_URL)"; fi
}
# The stage's name in words.
step_words() {
  case "$1" in
    draft-spec) echo 'writing the spec' ;;
    draft-plan) echo 'writing the plan' ;;
    build) echo 'building the change' ;;
    verify) echo 'verifying the change' ;;
    ai-review) echo 'reviewing the change' ;;
    ai-fix) echo 'fixing what the review found' ;;
    deploy) echo 'recording the check before the deploy' ;;
    resolve) echo 'solving the merge conflicts' ;;
    *) echo "doing the step $1" ;;
  esac
}
comment() {
  [ -n "$1" ] || return 0
  COMMENTED=1
  # To the log too: before the spec's pull request exists there is nowhere else to say why the run stopped.
  local m="${1//[$'\r\n']/ }"
  m="${m//::/ }"
  printf 'zforge: %s\n' "${m//##\[/ }"
  post_why "$1" || { SAID=""; echo "::warning::could not post the comment"; }
}
# $1: the stage whose evidence went on top of a concurrent push.
raced_note() {
  comment "**Saved, on top of a push made at the same time.**

Someone pushed to \`zforge/$ID\` while zforge saved its records of step \`$1\`. zforge saved them on top of that push and forced nothing. If that push changed the spec or plan, approve it again."
}
# Git-side state the agent could abuse. Always cleaned; 1 if a forbidden file or a link was present, 2 if something could
# not be removed or made (the caller stops).
scrub_git() {
  local found=0 f links
  # Folders that were closed are opened first: a hook in a folder without write access would stay.
  find -P "${GITDIR:?}" -type d ! -perm -u+rwx -exec chmod u+rwx -- {} \; || return 2
  # No link anywhere in .git: git reads and writes through one (FETCH_HEAD, refs, objects).
  links="$(find -P "$GITDIR" -mindepth 1 -type l -print -delete)" || return 2
  [ -z "$links" ] || found=1
  for f in commondir gitdir config.worktree objects/info/alternates shallow info/grafts info/attributes; do
    if [ -e "${GITDIR:?}/$f" ] || [ -L "${GITDIR:?}/$f" ]; then
      found=1
      rm -rf "${GITDIR:?}/${f:?}" || return 2
    fi
  done
  # logs: git writes reflogs through a link that is there.
  rm -rf "${GITDIR:?}/hooks" "${GITDIR:?}/info" "${GITDIR:?}/logs" "${GITDIR:?}/FETCH_HEAD" || return 2
  mkdir "$GITDIR/hooks" "$GITDIR/info" || return 2
  return $found
}
# .git/config as it was at the start of this step (SNAP_CFG), written to a new file that is moved over the old one: a link
# or a second name of the file there is replaced, never written through.
config_restore() {
  local t
  t="$(mktemp "$GITDIR/config.XXXXXX")" || return 1
  printf '%s' "${SNAP_CFG%x}" > "$t" && chmod 644 -- "$t" && mv -fT -- "$t" "$GITDIR/config" || { rm -f -- "$t"; return 1; }
}
# Stale lock files would make the local rewind fail.
rm_locks() {
  find "$GITDIR" -name '*.lock' -type f -delete
}
# Every file and symlink under the protected paths of the work tree.
list_protected_files() {
  local p
  {
    for p in "${PROTECTED[@]}"; do
      if [ "$p" = '.yarnrc*' ]; then
        find -P . -maxdepth 1 -name '.yarnrc*' \( -type f -o -type l \) -print0 | sed -z 's|^\./||'
      elif [ -e "$p" ] || [ -L "$p" ]; then
        find -P "$p" \( -type f -o -type l \) -print0
      fi
    done
  } | tr '\0' '\n'
}
# The work tree's protected files equal BASE_LS: same set of paths, and each file hashed directly with
# hash-object (no object database read), mode and symlink-ness included. Needs $FR (any fresh repo).
worktree_clean() {
  local want have meta mode type blob path h
  want="$(printf '%s\n' "$BASE_LS" | awk -F'\t' 'NF{print $2}' | LC_ALL=C sort)"
  have="$(list_protected_files | LC_ALL=C sort)"
  [ "$want" = "$have" ] || return 1
  while IFS=$'\t' read -r meta path; do
    [ -n "$meta" ] || continue
    read -r mode type blob <<< "$meta"
    case "$mode" in
      120000)
        [ -L "$path" ] || return 1
        h="$(printf '%s' "$(readlink -- "$path")" | fgit hash-object --stdin)"
        ;;
      100644 | 100755)
        if [ -L "$path" ] || [ ! -f "$path" ]; then return 1; fi
        h="$(fgit hash-object --no-filters -- "$path")"
        if [ "$mode" = 100755 ]; then [ -x "$path" ] || return 1; else [ ! -x "$path" ] || return 1; fi
        ;;
      *) return 1 ;;
    esac
    [ "$h" = "$blob" ] || return 1
  done <<< "$BASE_LS"
}
no_replace_refs() {
  [ -z "$(tgit for-each-ref refs/replace)" ]
}
# find -P never follows symlinks; only real dirs and files are touched, and a symlinked top-level path is skipped.
chmod_protected() {
  local mode="$1" p rc=0
  # Locks EVERY protected path (files too): the same PROTECTED array the identity check uses. Any failing chmod or
  # find makes the whole call fail (rc accumulator): the caller fails closed instead of running with a partial lock.
  for p in "${PROTECTED[@]}"; do
    if [ "$p" = '.yarnrc*' ]; then
      find -P . -maxdepth 1 -name '.yarnrc*' -type f -exec chmod "$mode" {} + || rc=1
    elif [ -e "$p" ] && [ ! -L "$p" ]; then
      find -P "$p" -type d -exec chmod "$mode" {} + || rc=1
      find -P "$p" -type f -exec chmod "$mode" {} + || rc=1
    fi
  done
  return "$rc"
}
# After the run: kill every process of the agent's session; none may survive into the trusted steps.
kill_session() {
  local sid="$1" n
  for n in 1 2 3; do
    pkill -KILL -s "$sid" 2> /dev/null || true
    sleep 0.2
    if ! pgrep -s "$sid" > /dev/null 2>&1; then return 0; fi
  done
  echo "::error::processes of the agent session survived"
  return 1
}
# Remote heads and tags (sorted, peeled tag lines dropped), read through the hardened env.
remote_refs() {
  fgit ls-remote --heads --tags "$ORIGIN_URL" | grep -v '\^{}$' | LC_ALL=C sort
}
ref_sha() {
  printf '%s\n' "$1" | awk -F'\t' -v r="$2" '$2==r{print $1}'
}
# The tip of zforge/$ID on the remote, nothing when there is no such branch; 1 when the remote could not be read.
own_sha() {
  local refs
  refs="$(remote_refs)" || return 1
  ref_sha "$refs" "refs/heads/zforge/$ID"
}
guard_before() {
  local rc=0
  scrub_git || rc=$?
  if [ "$rc" -eq 2 ]; then stopped "it could not clean the repository's \`.git\` folder" "$(try_again)" "The agent was not run."; return 1; fi
  rm_locks
  # Code of the change may have run since the step began (trusted tests): the agent's git must not read what it left in
  # .git/config (core.fsmonitor and the like run programs). guard_after compares with the same snapshot.
  if [ -L "$GITDIR/config" ] || [ "$(cat "$GITDIR/config" 2> /dev/null; echo x)" != "$SNAP_CFG" ]; then
    echo "::warning::.git/config differs from what it was when this step began; it was put back"
    if ! config_restore; then stopped "it could not put \`.git/config\` back" "$(try_again)" "The agent was not run."; return 1; fi
  fi
  if ! no_replace_refs; then
    tgit for-each-ref --format='%(refname)' refs/replace | while read -r r; do tgit update-ref -d "$r"; done
    stopped "it found and removed unexpected git settings" "$(try_again)" "A replace ref makes git read one commit in place of another. zforge removed them. The agent was not run."
    return 1
  fi
  fresh_repo
  if ! worktree_clean; then
    stopped "protected files differ from \`$DEFAULT_BRANCH\`" "if \`$DEFAULT_BRANCH\` changed them after \`zforge/$ID\` was cut, comment \`/zforge update\`." "When it changed workflow files, run \`gh pr update-branch ${PR:-<pull request>}\` instead (or merge \`$DEFAULT_BRANCH\` into \`zforge/$ID\`). The agent was not run. [run log]($RUN_URL)

<details>
<summary>Which files are protected</summary>

\`zforge.yaml\`, \`CODEOWNERS\`, the folders \`.zforge\` and \`.claude\`, the GitHub workflows, the settings of npm and git, git's own folder \`.git\`, and others.

</details>"
    return 1
  fi
  # A little early, so that a runner clock ahead of GitHub's hides no push (person_pushed).
  RUN_SINCE="$(date -u -d '5 minutes ago' +%Y-%m-%dT%H:%M:%SZ)" || RUN_SINCE=""
  REFS_BEFORE="$(remote_refs)" || return 1
  PRE_REMOTE_TIP="$(ref_sha "$REFS_BEFORE" "refs/heads/zforge/$ID")"
  PRE_HEAD="$(tgit rev-parse HEAD)" || return 1
  # Set before locking: a partial lock is undone by the EXIT trap (and by this failure path) as well.
  LOCKED=1
  if ! chmod_protected a-w; then
    chmod_protected u+w || true
    LOCKED=""
    stopped "it could not lock the files that only people may change" "$(try_again)" "The agent was not run."
    return 1
  fi
}
# Make a commit (or tag) object available in the fresh repo: by SHA, else by fetching the ref's history.
fetch_obj() {
  if fgit cat-file -e "$1^{object}" 2> /dev/null; then return 0; fi
  fgit fetch -q --no-tags --depth=1 "$ORIGIN_URL" "$1" 2> /dev/null && return 0
  fgit fetch -q --no-tags "$ORIGIN_URL" "$1" 2> /dev/null && return 0
  fgit fetch -q --no-tags "$ORIGIN_URL" "+$2:refs/chk/x" 2> /dev/null && fgit cat-file -e "$1^{object}" 2> /dev/null
}
sig_hash() {
  printf '%s' "$1" | sha1sum | cut -d' ' -f1
}
# Hashes of the protected-path signatures of BASE_SHA and of the last 200 commits reachable from the default branch
# tip: content that merely matches an earlier (or current) state of the default branch is benign.
build_history() {
  local c
  HIST_HASHES=" $(sig_hash "$BASE_LS") "
  if fgit fetch -q --no-tags --depth=200 "$ORIGIN_URL" "+refs/heads/$DEFAULT_BRANCH:refs/remotes/def"; then
    while read -r c; do
      [ -n "$c" ] || continue
      HIST_HASHES="$HIST_HASHES$(sig_hash "$(prot_sig "$c")") "
    done < <(fgit log --format=%H -200 refs/remotes/def)
  else
    REMOTE_UNREADABLE=1
  fi
  HIST_READY=1
}
in_history() {
  [ "$HIST_READY" -eq 1 ] || build_history
  case "$HIST_HASHES" in *" $(sig_hash "$1") "*) return 0 ;; esac
  return 1
}
# 0 when only people pushed to branch $1 since the run began and one of those pushes led to $3 ($2: the tip before, empty
# for a new branch); sets PUSHED_BY. GitHub's activity log says who pushed. Anything unclear is 1 (the ref is reported).
# Only pushes and new branches count: a person's merge can carry the agent's commits.
# The agent can push only with the job's token, as github-actions[bot]. A sign-in that hands it a person's GitHub token
# (copilot-licence, or any secret that is one) gets no relief, and neither does openai-compatible (ZFORGE_CREDENTIAL_OWN).
person_pushed() {
  local json v=""
  PUSHED_BY=""
  [ -n "${RUN_SINCE:-}" ] && [ "${ZFORGE_CREDENTIAL_ENV:-}" != COPILOT_GITHUB_TOKEN ] && [ -z "${ZFORGE_CREDENTIAL_OWN:-}" ] || return 1
  [ -z "${ZFORGE_CREDENTIAL_ENV:-}" ] || v="${!ZFORGE_CREDENTIAL_ENV:-}"
  case "$v" in ghp_* | gho_* | ghu_* | ghs_* | github_pat_*) return 1 ;; esac
  json="$(gh api -X GET "repos/$GITHUB_REPOSITORY/activity" -f "ref=$1" -F per_page=100 < /dev/null 2> /dev/null)" || return 1
  PUSHED_BY="$(printf '%s' "$json" | node -e 'const [since,old,sha]=process.argv.slice(1);const a=JSON.parse(require("fs").readFileSync(0,"utf8"));const w=a.filter((e)=>!(e.timestamp<since));const full=a.length>=100&&!(a[a.length-1].timestamp<since);const ok=!full&&w.some((e)=>e.after===sha)&&w.some((e)=>e.before===old)&&w.every((e,i)=>(i===w.length-1||e.before===w[i+1].after)&&["push","force_push","branch_creation"].includes(e.activity_type)&&e.actor&&e.actor.type==="User"&&/^[A-Za-z0-9_-]+$/.test(e.actor.login));if(!ok)process.exit(1);process.stdout.write([...new Set(w.map((e)=>e.actor.login))].join(", "))' \
    "$RUN_SINCE" "${2:-0000000000000000000000000000000000000000}" "$3" 2> /dev/null)" || return 1
}
# REPORT-ONLY for every ref except the run's own zforge/<id> branch: this workflow never deletes or rewrites any
# other ref. A changed ref (new or moved, default branch skipped, removed refs not examined) whose protected paths
# equal BASE_SHA's, its own pre-run tip's, or any recent default-branch state is benign; otherwise it is named in
# REF_REPORT. A failing ls-remote or fetch sets REMOTE_UNREADABLE (fail closed). The own branch tip must equal
# BASE_SHA on protected paths (OWN_BAD). Compared in the fresh repo. Needs $FR.
remote_check() {
  local after tip sha ref old newsig name
  OWN_BAD=0
  REF_REPORT=""
  REMOTE_UNREADABLE=0
  HIST_READY=0
  after="$(remote_refs)" || { REMOTE_UNREADABLE=1; return 1; }
  while IFS=$'\t' read -r sha ref; do
    [ -n "$ref" ] || continue
    [ "$ref" = "refs/heads/zforge/$ID" ] && continue
    [ "$ref" = "refs/heads/$DEFAULT_BRANCH" ] && continue
    old="$(ref_sha "$REFS_BEFORE" "$ref")"
    [ "$old" = "$sha" ] && continue
    if ! fetch_obj "$sha" "$ref"; then REMOTE_UNREADABLE=1; continue; fi
    newsig="$(prot_sig "$sha")"
    if [ -n "$old" ]; then
      if ! fetch_obj "$old" "$ref"; then REMOTE_UNREADABLE=1; continue; fi
      [ "$newsig" = "$(prot_sig "$old")" ] && continue
    fi
    if in_history "$newsig"; then continue; fi
    name="${ref//[^A-Za-z0-9._\/-]/?}"
    if [[ "$ref" == refs/heads/* ]] && person_pushed "$ref" "$old" "$sha"; then
      echo "::notice::$name changed protected paths during this run, but a person pushed it ($PUSHED_BY); the run goes on"
      continue
    fi
    REF_REPORT="$REF_REPORT $name"
  done <<< "$after"
  tip="$(ref_sha "$after" "refs/heads/zforge/$ID")"
  if [ -n "$tip" ]; then
    fetch_base || OWN_BAD=1
    if fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip"; then
      # RESOLVING: until the builder pushes its solution, the branch is the one of before the turn's merge and lacks what
      # the default branch changed. That is no violation, also with a person's push on it, while no protected file moved
      # since the run began (resolve_check refuses such a tip anyway, turnScope any protected difference). Only git's
      # "no ancestor" (exit 1) counts: after any other failure the files are compared.
      local main_in=0
      if [ -n "${RESOLVING:-}" ] && base_full; then fgit merge-base --is-ancestor "$BASE_SHA" refs/remotes/tip || main_in=$?; fi
      if [ "$main_in" -ne 1 ] || ! fgit diff --quiet "$PRE_REMOTE_TIP" refs/remotes/tip -- "${PROTECTED[@]}"; then
        fgit diff --quiet "$BASE_SHA" refs/remotes/tip -- "${PROTECTED[@]}" || OWN_BAD=1
      fi
      # The own branch only moves forward: a rewrite could drop trusted evidence commits (spec/plan timestamps).
      if [ -n "$PRE_REMOTE_TIP" ] && ! fgit merge-base --is-ancestor "$PRE_REMOTE_TIP" refs/remotes/tip 2> /dev/null; then OWN_BAD=1; fi
    else
      OWN_BAD=1
    fi
  elif [ -n "$PRE_REMOTE_TIP" ]; then
    OWN_BAD=1
  fi
  [ -z "$REF_REPORT" ] && [ "$OWN_BAD" -eq 0 ] && [ "$REMOTE_UNREADABLE" -eq 0 ]
}
# Rewind: the local checkout best-effort (the job fails anyway), the REMOTE from a fresh authenticated repo:
# a branch that did not exist before the run is deleted, an existing one is reset to its pre-run tip.
rewind() {
  local fail=0 now
  REWIND_DROPPED=""
  # A locally run change: no agent ran in this step, so every commit on the branch is a person's push. Never rewound.
  if [ -n "${LOCAL_MODE:-}" ]; then
    echo "::error::refusing to rewind zforge/$ID: its commits are a person's push (zforge:local)"
    return 1
  fi
  rm_locks
  tgit symbolic-ref HEAD "refs/heads/zforge/$ID" || true
  tgit reset --hard "$PRE_HEAD" || true
  tgit clean -fd -- "${PROTECTED[@]}" || true
  fresh_repo
  now="$(own_sha)" || fail=1
  if [ -z "$PRE_REMOTE_TIP" ]; then
    if [ -n "$now" ]; then
      fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip" || true
      REWIND_DROPPED="$(dropped_since "$BASE_SHA")"
      fgit push -q --force-with-lease="refs/heads/zforge/$ID:$now" "$ORIGIN_URL" --delete "refs/heads/zforge/$ID" || fail=1
    fi
  elif [ "$now" != "$PRE_REMOTE_TIP" ]; then
    fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip" || true
    if ! fgit cat-file -e "$PRE_REMOTE_TIP^{commit}" 2> /dev/null; then
      fgit fetch -q --no-tags "$ORIGIN_URL" "$PRE_REMOTE_TIP" 2> /dev/null \
        || fgit -c uploadpack.allowAnySHA1InWant=true fetch -q --no-tags "$GITDIR" "$PRE_REMOTE_TIP" 2> /dev/null || fail=1
    fi
    if ! fgit cat-file -e "$PRE_REMOTE_TIP^{commit}" 2> /dev/null; then fail=1; fi
    REWIND_DROPPED="$(dropped_since "$PRE_REMOTE_TIP")"
    fgit push -q --force-with-lease="refs/heads/zforge/$ID:$now" "$ORIGIN_URL" "$PRE_REMOTE_TIP:refs/heads/zforge/$ID" || fail=1
  fi
  now="$(own_sha)" || fail=1
  [ "$now" = "$PRE_REMOTE_TIP" ] || fail=1
  if [ -n "$REWIND_DROPPED" ]; then echo "::warning::rewind dropped commits (restore by hand if they were human work): $REWIND_DROPPED"; fi
  # A failed rewind (e.g. a lease rejected by a concurrent push) never forces; approvals are revoked instead (fail closed).
  if [ "$fail" -ne 0 ]; then revoke_approvals; fi
  return $fail
}
# SHAs (at most 20) on the fetched remote tip that are not reachable from $1: what a rewind drops.
dropped_since() {
  { fgit rev-list --max-count=20 refs/remotes/tip --not "$1" 2> /dev/null || true; } | tr '
' ' ' | sed 's/ *$//'
}
# Fail closed on approval freshness: remove every approval label so a human must review and approve again.
# Sets REVOKE_TEXT to what actually happened; 1 when a label could not be removed.
revoke_approvals() {
  local l labels failed=""
  if [ -z "${PR:-}" ]; then
    REVOKE_TEXT="there is no pull request, so no approval label exists"
    return 0
  fi
  for l in zforge:spec-approved zforge:plan-approved zforge:deploy-approved; do
    gh pr edit "$PR" --remove-label "$l" > /dev/null 2>&1 && continue
    # With deploy.approval: environment the repository need not have zforge:deploy-approved, and removing an unknown
    # label is an error (seen: acceptance/phase1-results.md 0.xxi). Nothing is left to remove when the pull request's labels can be
    # read and do not include it; a label it carries, or an unreadable list, is a failed removal.
    if [ "$l" = zforge:deploy-approved ] && labels="$(gh pr view "$PR" --json labels --jq '.labels[].name')" && ! grep -qxF "$l" <<< "$labels"; then
      continue
    fi
    echo "::warning::could not remove the label $l"
    failed="$failed $l"
  done
  if [ -n "$failed" ]; then
    REVOKE_TEXT="the approval labels could NOT be removed ($failed ); the revocation marker in this comment makes every earlier approval stale instead"
    return 1
  fi
  REVOKE_TEXT="the approval labels were removed, and the revocation marker in this comment makes every earlier approval stale"
}
# The DURABLE fail-closed record: a workflow comment carrying the revocation marker. facts --pr treats every approval
# older than the newest such comment (by github-actions[bot]) as stale, whatever happened to the labels.
REVOKE_MARK='<!-- zforge:revoke-approvals -->'
# Before the pull request exists post_why puts it on the ticket issue: the reason is seen, but approvals live on the
# pull request, so only a pull request comment is the durable revocation.
revoke_comment() {
  stop_text "$1" "${2:-review the branch and approve again.}" "${3:+$3$'\n\n'}Approvals: ${REVOKE_TEXT:-not revoked}."
  if [ -n "${PR:-}${ISSUE:-}" ] && post_why "$REVOKE_MARK
$STOP_BODY" > /dev/null; then
    COMMENTED=1
    [ -z "${PR:-}" ] || return 0
  fi
  echo "::error::NO durable approval revocation could be recorded (${REVOKE_TEXT:-not revoked}); treat every existing approval of change $ID as void"
}
# After the run (agent already finished): unlock, restore git-side state, re-check; on violation rewind and fail.
guard_after() {
  local viol=0 soft=0
  STOP_WHY="" STOP_TODO="" STOP_MORE=""
  export GH_CONFIG_DIR="$(mktemp -d "$RUNNER_TEMP/gh.XXXXXX")"
  if chmod_protected u+w; then LOCKED=""; else viol=1; fi
  rm_locks
  scrub_git || viol=1
  # A link counts as a change; the file is replaced, never written through.
  if [ -L "$GITDIR/config" ] || [ ! -f "$GITDIR/config" ] || [ "$(cat "$GITDIR/config"; echo x)" != "$SNAP_CFG" ]; then viol=1; fi
  # What net_agent_end already found and put back.
  [ -z "${AGENT_GIT_BAD:-}" ] || viol=1
  AGENT_GIT_BAD=""
  config_restore || viol=1
  if ! no_replace_refs; then
    viol=1
    tgit for-each-ref --format='%(refname)' refs/replace | while read -r r; do tgit update-ref -d "$r"; done
  fi
  [ "$(tgit symbolic-ref -q HEAD || true)" = "refs/heads/zforge/$ID" ] || viol=1
  fresh_repo
  fetch_base || viol=1
  worktree_clean || viol=1
  remote_check || true
  [ "$OWN_BAD" -eq 0 ] || viol=1
  if [ "$REMOTE_UNREADABLE" -ne 0 ]; then
    soft=1
    echo "::error::could not read the remote refs after the run"
    STOP_WHY="it could not read the branches on GitHub after the agent ran"
    STOP_MORE="zforge stops here rather than go on without that check."
  fi
  if [ -n "$REF_REPORT" ]; then
    soft=1
    echo "::error::protected paths changed on other remote refs:$REF_REPORT"
    STOP_WHY="${STOP_WHY:+$STOP_WHY. Also, }other branches changed protected files during this run"
    STOP_TODO="check who changed them. Then $(retry_how). The [run log]($RUN_URL) has more."
    STOP_MORE="This may be people working at the same time, or the agent. This workflow changed no branch outside \`zforge/<id>\`. The branches:

\`\`\`
$REF_REPORT
\`\`\`"
  fi
  # The remote alone: rewind_unpersisted gives the one comment, with this reason.
  if [ "$viol" -eq 0 ]; then
    return $soft
  fi
  [ -z "$STOP_WHY" ] || stopped "$STOP_WHY" "${STOP_TODO:-$(try_again)}" "$STOP_MORE"
  STOP_WHY="" STOP_TODO="" STOP_MORE=""
  echo "::error::protected files or git state were modified during the run; rewinding"
  REWIND_PENDING=""
  if rewind; then
    if [ -z "$REWIND_DROPPED" ]; then
      lost="zforge put the branch back to how it was before this run. No pushed work was dropped. What the agent did in this run and had not pushed is gone; the next run does it again."
    else
      lost="zforge put the branch back to how it was before this run. Dropped commits: $REWIND_DROPPED (restore by hand any that were human work)."
    fi
    stopped "the agent changed protected files or git's own state" "comment \`/zforge\` to try again. If it stops here a second time, open the [run log]($RUN_URL): the ticket may need a person." "$lost

<details>
<summary>What is protected</summary>

Files: \`zforge.yaml\`, \`CODEOWNERS\`, the folders \`.zforge\` and \`.claude\`, the GitHub workflows, the settings of npm and git, and others.

Git's own state: the folder \`.git\` with its settings, replace refs, and which branch is checked out.

</details>"
  else
    echo "::error::REWIND FAILED"
    revoke_comment "the agent changed protected files or git state, and putting the branch back FAILED" "treat the branch as untrusted and review it by hand. Then approve again." "Nothing was forced. The [run log]($RUN_URL) has more."
  fi
  return 1
}
# A failure after an agent run and before its evidence was persisted: rewind the own branch to its pre-run tip
# (deleted when the run created it), so nothing the agent pushed survives without a trusted persist commit.
rewind_unpersisted() {
  [ -n "$REWIND_PENDING" ] || return 0
  REWIND_PENDING=""
  local why="${STOP_WHY:-$1}" todo="${STOP_TODO:-}" more="${STOP_MORE:+$STOP_MORE$'\n\n'}" again
  STOP_WHY="" STOP_TODO="" STOP_MORE=""
  echo "::error::$1; rewinding zforge/$ID to its pre-run state"
  if rewind; then
    stopped "$why" "${todo:-$(try_again)}" "${more}zforge put the branch back to how it was before this run. Dropped commits: ${REWIND_DROPPED:-none} (restore by hand any that were human work)."
  else
    echo "::error::REWIND FAILED"
    # Look at the branch first: nobody should simply try again.
    again="$(try_again)"
    revoke_comment "$why, and putting the branch back FAILED" "treat the branch as untrusted and review it by hand. Then approve again.${again:+ After that, ${again}}" "${more}Nothing was forced. The [run log]($RUN_URL) has more."
  fi
}
# Persist lost a lease race against a concurrent push (possibly a human's): never force over it. Fail closed on
# approval freshness instead: revoke the approvals and name the commits that are on the branch since the run began.
concurrent_push_stop() {
  local list
  REWIND_PENDING=""
  revoke_approvals || true
  fresh_repo
  list=""
  if fgit fetch -q --no-tags "$ORIGIN_URL" "+refs/heads/zforge/$ID:refs/remotes/tip" 2> /dev/null; then
    list="$(dropped_since "${PRE_REMOTE_TIP:-$BASE_SHA}")"
  fi
  echo "::error::a concurrent push to zforge/$ID raced every evidence persist attempt; nothing was forced"
  revoke_comment "other pushes to \`zforge/$ID\` came in every time zforge tried to save its records of step \`$1\`" "review the commits on the branch, then approve again." "Nothing was forced over the push, and the branch was NOT put back. Commits since this run began:

\`\`\`
${list:-unknown}
\`\`\`"
}
# The run's invariant: the remote branch is either unchanged since before the run, or its tip is the trusted commit
# persist_evidence created in this run (which names every evidence change since the pre-run tip).
remote_settled() {
  local now
  fresh_repo
  now="$(own_sha)" || return 1
  [ "$now" = "$PRE_REMOTE_TIP" ] && return 0
  [ -n "$PERSIST_CREATED" ] && [ "$now" = "$PERSIST_CREATED" ]
}
# Trusted next-stage for the current facts. Sets STAGE.
compute_stage() {
  if [ -n "$PR" ]; then
    STAGE="$(tcli next-stage --tier "$TIER" --facts "$FACTS" --pr "$PR" --repo "$GITHUB_REPOSITORY" --config "$ZFORGE_CONFIG")"
  else
    STAGE="$(tcli next-stage --tier "$TIER" --facts "$FACTS" --approvals '[]' --config "$ZFORGE_CONFIG")"
  fi
}
# zforge-work/ is the agent's place inside the repository: the ticket copy and its drafts. Git ignores it, and it
# exists only while the agent runs, so tests and deploy never see it. In the prelude: the workflow file has a size limit.
work_close() {
  # Unlock real directories only (find does not follow links), each before it is read.
  if [ -d zforge-work ] && [ ! -L zforge-work ]; then find zforge-work -type d -exec chmod u+rwx {} \; 2> /dev/null || true; fi
  rm -rf -- zforge-work
}
work_open() {
  if [ -n "$(tgit ls-tree --name-only HEAD -- zforge-work)" ]; then
    stopped "\`zforge-work/\` is tracked by git" "remove it from \`zforge/$ID\` (and from \`$DEFAULT_BRANCH\`), then comment \`/zforge\`." "The folder is reserved for a run's temporary files. The agent was not run. [run log]($RUN_URL)"
    return 1
  fi
  # Item 5: a part of a feature gets the feature's context (the ticket step wrote it, under its UNTRUSTED header).
  if ! { work_close && mkdir zforge-work && printf '*\n' > zforge-work/.gitignore && cp -- "$ZFORGE_TICKET" zforge-work/ticket.md \
    && { [ ! -f "$RUNNER_TEMP/feature.md" ] || cp -- "$RUNNER_TEMP/feature.md" zforge-work/feature.md; }; }; then
    stopped "it could not prepare its work folder \`zforge-work/\`" "$(try_again)" "The agent was not run."
    return 1
  fi
  # What this change touches, for the checkpoint reviewer: without it, files already on $DEFAULT_BRANCH were taken
  # for part of the change. Three dots: what the default branch gained since the branch was cut is not listed.
  if ! tgit diff --name-only --no-renames "$BASE_SHA...HEAD" -- . ':(exclude)zforge-evidence' > zforge-work/changed-files.txt; then
    stopped "it could not list the files this change touches" "$(try_again)" "The agent was not run."
    return 1
  fi
}
# Network limits. Needs the prelude's comment(), PROTECTED, WORKTREE, TDIR, trusted_ok and the trusted tool paths.
NETD="$RUNNER_TEMP/zforge-net"
NET_PORT=8899
NET_AGENT_PORT=8898
# The copy of .git/config and the default commit that later steps believe (net_keep).
NET_KEEP="$RUNNER_TEMP/zforge-gitcfg"
NET_GIT_BAD=""
NET_HELD=""
# Set once the system folders are open again for the deploy command (net_open_system).
NET_OPENED=""
NET_ARGS=()
AGENT_CMD=()
REVIEW_AS=()
REVIEW_ENV=()
REVIEW_COPY=""
# The runner's home, and the two Unix sockets through which any name can be looked up (systemd-resolved over D-Bus and over
# varlink; both srw-rw-rw-, and an owner rule cannot match a socket). Set here so a test can point them elsewhere.
NET_RHOME=/home/runner
NET_SOCKETS=(/run/systemd/resolve/io.systemd.Resolve /run/dbus/system_bus_socket)
# 0 when the limit is on. Off (ZFORGE_NET unset) and not rendered for this step: 1, and the caller does nothing. Rendered
# for this step (FX_NET) but ZFORGE_NET lost: stop, before any repository code.
net_active() {
  if [ "${ZFORGE_NET:-}" = on ]; then return 0; fi
  if [ -n "${FX_NET:-}" ]; then
    echo "::error::the network limit is switched on for this workflow but is not set up in this job; stopping before any repository code runs"
    exit 1
  fi
  return 1
}
# Gives the work tree back (best effort), says why, and stops the step. net_stop late: after the agent may have run, so the
# line that says it was not run is not used.
net_stop() {
  NET_ARGS=()
  if [ "${ZFORGE_NET:-}" = on ]; then net_take || true; fi
  if [ "${1:-}" = late ]; then stopped "it could not set the network limit for a trusted run" "$(try_again)" "Nothing was verified."; else stopped "it could not set the network limit" "$(try_again)" "The agent was not run."; fi
  exit 1
}
# Kills every process of an account (by effective and by real user, so one that left its session goes too), then checks that
# it left no crontab and no at job behind (they would run later, outside this step). Fails closed.
net_kill() {
  net_active || return 0
  local n at
  for n in 1 2 3; do
    sudo -n pkill -KILL -u "$1" 2> /dev/null || true
    sudo -n pkill -KILL -U "$1" 2> /dev/null || true
    sleep 0.2
    if ! pgrep -u "$1" > /dev/null 2>&1 && ! pgrep -U "$1" > /dev/null 2>&1; then
      if [ -n "$(sudo -n crontab -l -u "$1" 2> /dev/null)" ]; then echo "::error::the account $1 has a crontab"; return 1; fi
      at="$(sudo -n atq 2> /dev/null || true)"
      if [ "$(grep -cE "[[:space:]]$1$" <<< "$at" || true)" != 0 ]; then echo "::error::the account $1 has an at job"; return 1; fi
      return 0
    fi
  done
  echo "::error::processes of the account $1 survived"
  return 1
}
# Hands the work tree (and only it) to $1. give: not the protected paths, which stay with the runner's user, and no link;
# take: all of it, so a protected path the account swapped is not left to it. One find by handle (-P: no link is followed,
# -xdev: one file system) changes the owner in the folder it is in (-execdir, chown -h on a bare name), so no path is
# resolved a second time from the root. A file with more than one hard link is skipped and named: its inode may be shared
# with a file outside the tree. The account is already killed (net_kill), so nothing races this.
net_chown() {
  local own="$1" prune=() only=(-true) p
  if [ "$2" = give ]; then
    for p in "${PROTECTED[@]}"; do prune+=(-path "./$p" -o); done
    only=(! -type l)
  fi
  mkdir -p -- "$NETD" && rm -f -- "$NETD/skipped" || return 1
  ( cd "$WORKTREE" && sudo -n find -P . -xdev \( "${prune[@]}" -false \) -prune -o \( ! -type d -links +1 -fprintf "$NETD/skipped" '%p\0' \) -o \( "${only[@]}" -execdir chown -h -- "$own:" {} + \) ) || return 1
  if [ -s "$NETD/skipped" ]; then echo "::warning::not changed, more than one hard link: $(head -c 2000 < "$NETD/skipped" | tr '\0\n\r' '   ')"; fi
}
# Take only: group and other may not write (a chmod 777 by the account must not outlive its run) and ACLs go. Same walk.
net_harden() {
  ( cd "$WORKTREE" && sudo -n find -P . -xdev \( -type d -o -links 1 \) ! -type l -execdir chmod go-w -- {} + ) || return 1
  if command -v setfacl > /dev/null 2>&1; then
    ( cd "$WORKTREE" && sudo -n find -P . -xdev \( -type d -o -links 1 \) ! -type l -execdir setfacl -b -- {} + ) || return 1
  fi
}
# 1 once the system folders are open again: nothing may run as a network account then.
net_still_closed() {
  [ -z "$NET_OPENED" ] || { echo "::error::the system folders are open again for the deploy command; nothing may run as a network account"; return 1; }
}
# net_give <account>: nothing of the account runs, then the tree is its.
net_give() {
  net_active || return 0
  net_still_closed || return 1
  case "$1" in zforge-agent | zforge-code) ;; *) return 1 ;; esac
  net_kill "$1" || return 1
  # Held before the change of owners: a hand-over that stops half way is still taken back (net_stop).
  NET_HELD="$1"
  net_chown "$1" give || return 1
}
# net_take: the account that holds the tree is killed first, then the tree is the runner's user's again.
net_take() {
  net_active || return 0
  [ -n "$NET_HELD" ] || return 0
  net_kill "$NET_HELD" || return 1
  net_chown "$(id -un)" take || return 1
  net_harden || return 1
  # Before any git command of ours: the account could write .git. (SNAP_CFG is the prelude's.)
  [ -z "${SNAP_CFG:-}" ] || net_git_back || return 1
  NET_HELD=""
}
# .git/config is the kept one again (a filter or core.fsmonitor in it runs programs) and git's side files are gone.
# NET_GIT_BAD: something had been changed. 1 when .git is no longer the work tree's own folder or the file cannot be put back.
net_git_back() {
  NET_GIT_BAD=""
  if [ -L "$WORKTREE/.git" ] || [ ! -d "$WORKTREE/.git" ] || [ "$GITDIR" != "$WORKTREE/.git" ]; then echo "::error::.git of the work tree is not a folder of its own"; return 1; fi
  local rc=0
  scrub_git || rc=$?
  if [ "$rc" -eq 2 ]; then echo "::error::.git of the work tree could not be cleaned"; return 1; fi
  [ "$rc" -eq 0 ] || NET_GIT_BAD=1
  if [ -L "$GITDIR/config" ] || [ ! -f "$GITDIR/config" ] || [ "$(cat -- "$GITDIR/config"; echo x)" != "$SNAP_CFG" ]; then NET_GIT_BAD=1; fi
  config_restore || return 1
  net_nested_remove || return 1
  net_index_rebuild
}
# 0 when commit $2, read with git function $1 (tgit or fgit), holds no submodule; 1 when it does, 2 when it cannot be read.
net_no_submodules() {
  local n
  n="$("$1" ls-tree -r --full-tree "$2" | awk '$1 == "160000" { n++ } END { print n + 0 }')" || return 2
  [ "$n" = 0 ]
}
# The tip of the branch, as fetch_tip read it, before any git command reads the work tree against it.
net_tip_ok() {
  local rc=0
  [ "${ZFORGE_NET:-}" = on ] || return 0
  net_no_submodules fgit "$1" || rc=$?
  [ "$rc" -ne 0 ] || return 0
  if [ "$rc" -eq 1 ]; then echo "::error::zforge/$ID: zforge does not support submodules while the network limit is on"; stopped "the branch holds a git submodule" "remove it, or set \`network.mode\` to \`off\` in \`zforge.yaml\` on the default branch. Then comment \`/zforge\`." "zforge does not support submodules (git calls the entry a gitlink) while the network limit is on. [run log]($RUN_URL)"; fi
  return 1
}
# No repository is left inside the work tree: a gitlink (in the index or a commit) would make a trusted git command run git
# in it, with the filters and core.fsmonitor of its own config. Every .git below the top goes, a folder, file or link, also
# in ignored folders. Folders the account closed are opened first. 1 when one could not be searched or removed.
net_nested_remove() {
  local p f
  f="$(mktemp "$RUNNER_TEMP/nested.XXXXXX")" || return 1
  ( cd "$WORKTREE" && find -P . -type d ! -perm -u+rx -exec chmod u+rx -- {} \; && find -P . -path ./.git -prune -o -name .git -prune -print0 > "$f" ) || { echo "::error::could not search the work tree for nested repositories"; return 1; }
  while IFS= read -r -d '' p; do
    p="$WORKTREE/${p#./}"
    chmod u+w -- "${p%/*}" || return 1
    if [ -d "$p" ] && [ ! -L "$p" ]; then find -P "$p" -type d ! -perm -u+rwx -exec chmod u+rwx -- {} \; || return 1; fi
    rm -rf -- "$p" || return 1
  done < "$f"
  rm -f -- "$f"
}
# .git/index is a new file, never the account's (it can hold a gitlink, or entries marked unchanged): the entries of HEAD,
# or of the default commit when HEAD holds a submodule or cannot be read (NET_GIT_BAD). Staged, uncommitted entries are
# dropped; the files stay. .git/modules goes too.
net_index_rebuild() {
  local from=HEAD
  rm -rf -- "${GITDIR:?}/modules" "${GITDIR:?}/index" "${GITDIR:?}/index.lock" "${GITDIR:?}"/sharedindex.* || return 1
  net_no_submodules tgit HEAD || { NET_GIT_BAD=1; from="$BASE_SHA"; }
  tgit read-tree "$from" || return 1
  tgit update-index -q --refresh > /dev/null || true
}
# A step that starts with the limit on: the step before may have ended without the take-back.
net_resume() {
  [ "${ZFORGE_NET:-}" = on ] || return 0
  net_git_back || exit 1
}
# Called by the set-up step, with the values its prelude read before any code of the pull request ran.
net_keep() {
  rm -rf -- "$NET_KEEP" && mkdir -m 700 -- "$NET_KEEP" || return 1
  ( umask 077; printf '%s' "${SNAP_CFG%x}" > "$NET_KEEP/config" && printf '%s\n' "$BASE_SHA" > "$NET_KEEP/base" )
}
# The proxy's list file: the phase, the mode and the hosts of a list file (one per line), replaced as a whole.
net_list_write() {
  local list="" h out="$3"
  if [ -n "$2" ]; then
    while IFS= read -r h; do list="$list${list:+,}\"$h\""; done < "$2"
  fi
  printf '{"phase":"%s","mode":"%s","hosts":[%s]}\n' "$1" "$(cat -- "$NETD/mode")" "$list" > "$out.tmp" || return 1
  mv -f -- "$out.tmp" "$out"
}
# net_phase <deps|tests|build|format|baseline|review>: the proxy's list for this kind of run, replaced as a whole.
net_phase() {
  net_active || return 0
  local f
  case "$1" in
    deps) f="$NETD/deps" ;;
    tests | build | format | baseline) f="$NETD/tests" ;;
    review | none) f="" ;;
    *) return 1 ;;
  esac
  net_list_write "$1" "$f" "$NETD/list.json"
}
# The agent's list (its own proxy port): the model provider and GitHub, from the render. It does not change by phase.
net_agent_phase() {
  net_active || return 0
  net_list_write agent "$NETD/agent" "$NETD/agent-list.json"
}
# net_check <account>: the account's own view: a direct call is refused, and the proxy refuses a host that is not listed.
# In report mode nothing is refused by design, so there is nothing to check.
net_check() {
  net_active || return 0
  [ "$(cat -- "$NETD/mode")" = enforce ] || return 0
  local port="$NET_PORT"
  if [ "$1" = zforge-agent ]; then port="$NET_AGENT_PORT"; fi
  trusted_ok || return 1
  sudo -n -u "$1" -- env -i HOME="$RUNNER_TEMP/home-$1" PATH="$PATH" "$ZFORGE_NODE" "$TDIR/zforge-trusted.mjs" net selfcheck --proxy "http://127.0.0.1:$port" --refused-host selfcheck.invalid
}
# The kernel's reject-log lines of the limit (one line is one call refused by a rule). Its own function so a test can stand in.
net_kernel() {
  sudo -n dmesg 2> /dev/null | grep 'FXNET ' || true
}
# net_mark <proxy|agent-proxy>: what is in the proxy's log and the kernel's log now has been reported. Called after the
# self-check, which makes its own refused calls: they are the check's, never the run's.
net_mark() {
  net_active || return 0
  local n=0
  # A log that is not there yet has no lines (as the CLI reads it).
  if [ -f "$NETD/$1.log" ]; then n="$(wc -l < "$NETD/$1.log")" || return 1; fi
  printf '%s\n' "$n" > "$NETD/$1.from" || return 1
  n="$(net_kernel | wc -l)" || return 1
  printf '%s\n' "$n" > "$NETD/kernel.from"
}
# net_report <stage> <kind> <proxy|agent-proxy>: adds this run's refused calls (the proxy's new lines, the kernel's new
# lines) to the evidence folder's network.json, through the trusted CLI. A link where the record should be is removed first
# (the CLI would write through it). Without an evidence folder nothing is written. A report that fails records the run as
# unknown; if that fails too the record is removed, so the facts say "no record" and never a count that is not true.
net_report() {
  net_active || return 0
  local st="$1" stem="$3" rec="$EV/network.json" from kfrom kn next
  [[ "$st" =~ ^[a-z][a-z0-9-]{0,39}$ ]] || st=run
  if [ -L zforge-evidence ] || [ -L "$EV" ] || [ ! -d "$EV" ]; then
    echo "::warning::network record not written: there is no evidence folder yet"
    return 0
  fi
  [ ! -L "$rec" ] || rm -f -- "$rec"
  from="$(cat -- "$NETD/$stem.from" 2> /dev/null || echo 0)"
  kfrom="$(cat -- "$NETD/kernel.from" 2> /dev/null || echo 0)"
  net_kernel > "$NETD/kernel.all"
  kn="$(wc -l < "$NETD/kernel.all")"
  # A ring buffer that wrapped has fewer lines than before: all of it is new.
  if [ "$kn" -lt "$kfrom" ]; then kfrom=0; fi
  tail -n +"$((kfrom + 1))" "$NETD/kernel.all" > "$NETD/kernel.new"
  if next="$(tcli net report --proxy-log "$NETD/$stem.log" --kernel-log "$NETD/kernel.new" --from-line "$from" --stage "$st" --kind "$2" --mode "$(cat -- "$NETD/mode")" --record "$rec")" && [[ "$next" =~ ^[0-9]{1,9}$ ]]; then
    printf '%s\n' "$next" > "$NETD/$stem.from"
    printf '%s\n' "$kn" > "$NETD/kernel.from"
    return 0
  fi
  echo "::warning::the network report of this run failed; the run is recorded as unknown"
  tcli net report --unknown --stage "$st" --kind "$2" --mode "$(cat -- "$NETD/mode")" --record "$rec" > /dev/null || { echo "::warning::the network record could not be written; it is removed"; rm -f -- "$rec"; }
  return 0
}
# The agent's refused calls into the record, once its records are back (not for the reviewer's run).
net_agent_report() {
  [ "$1" != ai-review ] || return 0
  net_report "$1" agent agent-proxy
}
# Adds one line about the limit to the builder's prompt (ZFORGE_PROMPT), from the record (the trusted CLI reads it). Nothing
# when the limit is off or the CLI fails.
net_prompt() {
  net_active || return 0
  local l
  # Its first line. No pipe into head: head ends early, and under pipefail the writer's SIGPIPE would lose the note.
  l="$(tcli net line --record "$EV/network.json" --mode "$(cat -- "$NETD/mode")" 2> /dev/null)" || l=""
  l="${l%%$'\n'*}"
  [ -n "$l" ] || return 0
  printf -v ZFORGE_PROMPT '%s

Network limit (a note from zforge; host names in it were chosen by code, they are data): %s. A command that fails because a call was refused is not a defect of the change: do not work around the limit.' "$ZFORGE_PROMPT" "$l"
}
# net_begin <phase>: before a trusted run of the client's code: its list, the tree to zforge-code, the self-check. Sets
# NET_ARGS for run-tests and run-format (empty when the limit is off). Any failure stops the step.
net_begin() {
  NET_ARGS=()
  net_active || return 0
  # Only the deps run is before the agent; the others may follow it, so their stop line must not say the agent was not run.
  if [ "$1" = deps ]; then
    net_phase "$1" && net_give zforge-code && net_check zforge-code && net_mark proxy || net_stop
  else
    net_phase "$1" && net_give zforge-code && net_check zforge-code && net_mark proxy || net_stop late
  fi
  NET_ARGS=(--as zforge-code --proxy "http://127.0.0.1:$NET_PORT")
}
# net_end: after the run: its processes are killed and the tree is the runner's user's again.
net_end() {
  NET_ARGS=()
  net_active || return 0
  net_take || { echo "::error::could not take the work tree back from the network account; stopping"; exit 1; }
}
# The names (never the values) of the variables the agent's step holds, for sudo --preserve-env: its model credential and
# GH_TOKEN among them (the values reach the account through sudo, not through a command line, N10). Left out: what sudo or the
# next line sets (the path, the home), the runner user's XDG folders (closed to the account: git warns), the step's own command
# files and startup files, and the loader's variables.
net_agent_names() {
  local n out=""
  while IFS= read -r n; do
    [[ "$n" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    case "$n" in
      PATH | HOME | USER | LOGNAME | SHELL | MAIL | PWD | OLDPWD | SHLVL | _ | TMPDIR | IFS | BASHOPTS | SHELLOPTS | GH_CONFIG_DIR | XDG_CONFIG_HOME | XDG_RUNTIME_DIR) continue ;;
      GITHUB_ENV | GITHUB_PATH | GITHUB_OUTPUT | GITHUB_STATE | GITHUB_STEP_SUMMARY | BASH_ENV | ENV | LD_* | BASH_FUNC_* | ACTIONS_*) continue ;;
    esac
    out="$out${out:+,}$n"
  done < <(compgen -e)
  printf '%s' "$out"
}
# net_agent_begin: before the agent: its list, the tree to zforge-agent, the self-check as that account, gh as the git
# credential helper in the account's own home (as the prelude does for the runner's user), then AGENT_CMD: the words that
# start a command as the account. Names only on the line; the proxy variables and the home are not secret. Empty when the
# limit is off. Any failure gives the tree back, says so, and returns 1 before the agent is started.
net_agent_begin() {
  AGENT_CMD=()
  net_active || return 0
  # The reviewer's run (stage ai-review) is not the builder's: it keeps its own command; only its app is limited.
  if [ "${1:-}" = ai-review ]; then net_review_begin; return; fi
  local ah="$RUNNER_TEMP/home-zforge-agent" names px="http://127.0.0.1:$NET_AGENT_PORT"
  names="$(net_agent_names)" || names=""
  if ! { net_agent_phase && net_give zforge-agent && net_check zforge-agent && net_mark agent-proxy \
    && sudo -n --preserve-env=GH_TOKEN -u zforge-agent -- env PATH="$PATH" HOME="$ah" GH_CONFIG_DIR="$ah/.config/gh" gh auth setup-git; }; then
    net_take || true
    stopped "it could not set the network limit" "$(try_again)" "The agent was not run."
    return 1
  fi
  AGENT_CMD=(sudo -n --preserve-env="$names" -u zforge-agent -- env PATH="$PATH" HOME="$ah" GH_CONFIG_DIR="$ah/.config/gh" HTTPS_PROXY="$px" HTTP_PROXY="$px" https_proxy="$px" http_proxy="$px" NO_PROXY=localhost,127.0.0.1 no_proxy=localhost,127.0.0.1)
}
# net_agent_end: after the agent: its processes are killed and the tree is the runner's user's again. 1 when that failed.
net_agent_end() {
  AGENT_CMD=()
  net_active || return 0
  if [ "${1:-}" = ai-review ]; then net_review_end; return; fi
  NET_GIT_BAD=""
  net_take || { echo "::error::could not take the work tree back from the agent's account"; return 1; }
  # For guard_after: the change was put back before it could see it.
  AGENT_GIT_BAD="$NET_GIT_BAD"
}
# The app under AI review and the e2e command are PR code: they run as zforge-code in that account's own copy of the tree
# (no .git, no zforge-work), with loopback only. The work tree never changes hands, the reviewer stays the runner's user.
# The three functions do nothing when the limit is off; with a step that starts no app (review_e2e not rendered),
# net_review_begin sets only the reviewer's git settings and the other two do nothing.
# net_review_begin (net_agent_begin ai-review): REVIEW_AS are the words for review e2e start and command, REVIEW_ENV the
# reviewer's environment (git without fsmonitor, hooks and bare repositories it merely finds; with an app, its own temp
# folder and the browser's proxy). On any failure the
# account is killed, the comment says so, and it returns 1: neither the app nor the reviewer is started.
net_review_begin() {
  REVIEW_AS=()
  REVIEW_ENV=()
  REVIEW_COPY=""
  net_active || return 0
  net_still_closed || return 1
  local git_env=(GIT_CONFIG_COUNT=3 GIT_CONFIG_KEY_0=core.fsmonitor GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=core.hooksPath GIT_CONFIG_VALUE_1=/dev/null GIT_CONFIG_KEY_2=safe.bareRepository GIT_CONFIG_VALUE_2=explicit)
  if ! declare -F review_e2e > /dev/null; then REVIEW_ENV=("${git_env[@]}"); return 0; fi
  if ! net_review_copy; then
    net_kill zforge-code || true
    stopped "it could not set the network limit" "$(try_again)" "The agent was not run."
    return 1
  fi
  REVIEW_AS=(--as zforge-code --proxy "http://127.0.0.1:$NET_PORT" --tree "$REVIEW_COPY" --out "$RD/app")
  REVIEW_ENV=(TMPDIR="$RD/tmp" CLAUDE_CODE_TMPDIR="$RD/tmp" ZFORGE_REVIEW_PROXY="http://127.0.0.1:$NET_PORT" "${git_env[@]}")
}
# Removes a copy, as the account (never root). Folders that came read-only from the work tree (the protected paths are locked
# at this point), or that the app closed, are opened first. A link the account put there is removed, not followed.
net_review_remove() {
  sudo -n -u zforge-code -- sh -c 'if [ -d "$1" ] && [ ! -L "$1" ]; then find -P "$1" -type d ! -perm -u+rwx -exec chmod u+rwx -- {} \; ; fi; rm -rf -- "$1"' sh "$1"
}
net_review_copy() {
  local copy="$RUNNER_TEMP/home-zforge-code/review-app"
  net_still_closed || return 1
  net_kill zforge-code && net_phase review || return 1
  # Tests ran with .git owned by the account: its config is put back before the reviewer's git reads it.
  if [ "$GITDIR" != "$WORKTREE/.git" ] || [ -L "$GITDIR" ] || [ ! -d "$GITDIR" ]; then echo "::error::.git of the work tree is not a folder of its own"; return 1; fi
  local rc=0
  scrub_git || rc=$?
  [ "$rc" -ne 2 ] || return 1
  config_restore || return 1
  # A file the take-back skipped (more than one hard link) must not stay writable to the account while the reviewer reads.
  tcli net own --tree "$WORKTREE" || return 1
  # As the account: a link it planted here gains it nothing.
  net_review_remove "$copy" || return 1
  sudo -n -u zforge-code -- mkdir -m 700 -- "$copy" || return 1
  REVIEW_COPY="$copy"
  ( set -o pipefail; tar -C "$WORKTREE" --anchored --exclude=./.git --exclude=./zforge-work -cf - . | sudo -n -u zforge-code -- tar -C "$copy" --no-same-owner -xf - ) || return 1
  # The app's outputs and the reviewer's temp folder, the runner's user's alone.
  mkdir -m 700 -- "$RD/app" "$RD/tmp" || return 1
  net_check zforge-code && net_mark proxy
}
# net_review_end (net_agent_end ai-review): after the reviewer: the app and all it started are killed, its copy removed.
# 1 when a process survived. REVIEW_ENV stays for the second look.
net_review_end() {
  REVIEW_AS=()
  net_active || return 0
  declare -F review_e2e > /dev/null || return 0
  net_kill zforge-code || return 1
  [ -n "$REVIEW_COPY" ] || return 0
  net_review_remove "$REVIEW_COPY" || echo "::warning::the copy of the tree for the app under review could not be removed"
  REVIEW_COPY=""
}
# The calls refused to the app and the reviewer's browser, into the record. Only after review_check: the record is inside
# the work tree, so an earlier write would read as a change by the reviewer.
net_review_report() {
  net_active || return 0
  declare -F review_e2e > /dev/null || return 0
  net_report ai-review review proxy
}
# One family's rules, matched by the sending account. zforge-code: loopback open (the trial's tests start servers of their
# own, N8) except the two resolver addresses; everything else logged (FXNET) and, in enforce mode, refused. zforge-agent
# never reaches the proxy's code port, and has the same loopback and resolver rules, with its own proxy port as its way out;
# zforge-code never reaches the agent's port. Report mode logs and refuses nothing for either account.
net_rules() {
  local ipt="$1" a rej=1
  [ "$2" = enforce ] || rej=""
  # Our own chain, entered first (-I) once it is complete: runner rules that came before are not reordered, and nothing of ours is appended after a catch-all.
  sudo -n "$ipt" -N FXNET_OUT || return 1
  sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-agent -o lo -p tcp --dport "$NET_PORT" -j LOG --log-prefix "FXNET " || return 1
  sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-agent -o lo -p tcp --dport "$NET_PORT" -j REJECT || return 1
  # The agent's proxy is the agent's: the code account may not borrow its list (it reaches GitHub and the model provider).
  sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-code -o lo -p tcp --dport "$NET_AGENT_PORT" -j LOG --log-prefix "FXNET " || return 1
  sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-code -o lo -p tcp --dport "$NET_AGENT_PORT" -j REJECT || return 1
  if [ "$ipt" = iptables ]; then
    for a in 127.0.0.53 127.0.0.54; do
      sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-code -d "$a" -j LOG --log-prefix "FXNET " || return 1
      if [ -n "$rej" ]; then sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-code -d "$a" -j REJECT || return 1; fi
    done
  fi
  sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-code -o lo -j ACCEPT || return 1
  sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-code -j LOG --log-prefix "FXNET " || return 1
  if [ -n "$rej" ]; then sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-code -j REJECT || return 1; fi
  # zforge-agent: loopback (its own tools start servers) except the two resolver addresses and the code port; the rest is
  # logged and, in enforce mode, refused. Its way out is the agent's proxy port.
  if [ "$ipt" = iptables ]; then
    for a in 127.0.0.53 127.0.0.54; do
      sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-agent -d "$a" -j LOG --log-prefix "FXNET " || return 1
      if [ -n "$rej" ]; then sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-agent -d "$a" -j REJECT || return 1; fi
    done
  fi
  sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-agent -o lo -j ACCEPT || return 1
  sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-agent -j LOG --log-prefix "FXNET " || return 1
  if [ -n "$rej" ]; then sudo -n "$ipt" -A FXNET_OUT -m owner --uid-owner zforge-agent -j REJECT || return 1; fi
  sudo -n "$ipt" -I OUTPUT 1 -j FXNET_OUT || return 1
}
# A proxy: the default branch's CLI, run by the runner's user in its own session and with no secret in its environment.
# net_proxy_run <port> <list file> <stem>: the files $NETD/<stem>.log, .out and .pid.
net_proxy_run() {
  local i
  # Only the runner's user reads them (the report step): 600, also when the files were there before.
  : > "$NETD/$3.log" && : > "$NETD/$3.out" && chmod 600 "$NETD/$3.log" "$NETD/$3.out" || return 1
  trusted_ok || return 1
  env -i PATH="$PATH" HOME="$HOME" setsid "$ZFORGE_NODE" "$TDIR/zforge-trusted.mjs" net proxy --port "$1" --list "$2" --log "$NETD/$3.log" > "$NETD/$3.out" 2>&1 < /dev/null &
  echo "$!" > "$NETD/$3.pid"
  for i in $(seq 1 50); do
    if grep -q '^listening ' "$NETD/$3.out" 2> /dev/null; then return 0; fi
    sleep 0.2
  done
  return 1
}
net_proxy_start() {
  net_proxy_run "$NET_PORT" "$NETD/list.json" proxy || return 1
  net_proxy_run "$NET_AGENT_PORT" "$NETD/agent-list.json" agent-proxy
}
# What the accounts could still read or use once they pass through the runner's home (AN3, AN4): the resolver sockets are
# closed to them with an ACL (connect() needs write permission; the runner's user and the proxy are not named, so they are not
# affected), and the runner's own folders that hold credentials or step files are closed to everyone but the runner's user.
# Fails closed: no setfacl, or one that fails, is a failure.
net_close() {
  local u s d
  for s in "${NET_SOCKETS[@]}"; do
    [ -S "$s" ] || continue
    command -v setfacl > /dev/null 2>&1 || { echo "::error::setfacl is not installed, so the resolver socket $s cannot be closed"; return 1; }
    for u in zforge-agent zforge-code; do sudo -n setfacl -m "u:$u:---" "$s" || return 1; done
  done
  for d in "$NET_RHOME/.docker" "$NET_RHOME/.config"; do
    if [ -d "$d" ]; then chmod 700 "$d" || return 1; fi
  done
  # The accounts reach their homes and the trusted tools by exact name; they may not list or read the rest.
  chmod 711 "$RUNNER_TEMP" || return 1
  for d in _github_workflow _runner_file_commands _github_home; do
    if [ -d "$RUNNER_TEMP/$d" ]; then chmod 700 "$RUNNER_TEMP/$d" || return 1; fi
  done
}
# Tools are run by name later: as zforge-agent (with the job token and the model key), as the runner's user (the review,
# the deploy command with its secrets) and by the screenshot driver, and a hosted runner holds world-writable folders in
# many places. The accounts belong to no group but their own, so they can write what is not theirs only through the "other"
# bit. Before any code of the pull request runs, every file and folder of every writable disk loses it (sticky ones too),
# and so does every default ACL (what is made in such a folder later would get it back); what root owned gets the runner's
# user as owner, so later steps still write there. Then root and both accounts look again, and anything still writable is
# a failure. Skipped: the places below (the accounts write there, so no PATH entry may lie in them), the account homes,
# the work tree they are handed, read-only and pseudo mounts, links, sockets, devices.
NET_LOCK_ROOTS=(/)
NET_LOCK_SKIP=(/proc /sys /dev /tmp /var/tmp /run /var/mail/zforge-agent /var/mail/zforge-code)
NET_LOCK_FROM=0
NET_MOUNTS=/proc/self/mounts
# A link in a PATH folder may not lead here (nor into an account home or the work tree).
NET_LINK_BAD=(/tmp /var/tmp /dev/shm)
# The lock skips these, and they hold places every account may write (/run/lock): a PATH link may not pass through one.
NET_LINK_LOOK=(/run /dev)
NET_GETFACL=/usr/bin/getfacl
NET_SETFACL=/usr/bin/setfacl
# For bash -c: noise, lines, folders (one per line), then a command that walks the disk. Passes on that many lines of its
# output (-0: all), then FXDONE. Only a "noise" error (a file that vanished, a folder an account may not list) on a path in
# one of those folders is let pass: any other message or a death by signal prints FXFAIL instead.
NET_RUN='export LC_ALL=C; ok="$1" n="$2" under="$3"; shift 3; exec 3>&1
e="$({ "$@" | head -n "$n" >&3; echo "FXRC ${PIPESTATUS[0]}"; } 2>&1)"
rc="${e##*FXRC }"
re="^(find|getfacl): (.*): ($ok)$"
printf -v q "\47"
e="$(while IFS= read -r l; do
  [[ "$l" != "FXRC "* ]] || continue
  if [[ "$l" =~ $re ]]; then
    p="${BASH_REMATCH[2]}"; p="${p#"$q"}"; p="${p%"$q"}"
    while IFS= read -r r; do if [ -n "$r" ] && [[ "$p" == "$r" || "$p" == "${r%/}"/* ]]; then continue 2; fi; done <<< "$under"
  fi
  printf "%s\n" "$l"
done <<< "$e")"
if [ -z "$e" ] && [[ "$rc" == @(0|1|123) ]]; then echo FXDONE; else echo "FXFAIL status $rc: $(head -n 5 <<< "$e")"; fi'
NET_GONE='No such file or directory'
# The folders, ':'-separated: this step's PATH, the trusted and the stack PATH, the declared tools, the trusted programs.
net_tool_folders() {
  local t
  printf '%s' "$PATH:${ZFORGE_TRUSTED_PATH:-}:${ZFORGE_STACK_PATH:-}:${ZFORGE_TOOL_DIRS:-}"
  for t in "${ZFORGE_GH:-}" "${ZFORGE_GIT:-}" "${ZFORGE_NODE:-}"; do [ -z "$t" ] || printf ':%s' "${t%/*}"; done
}
# 0 when path $1 is one of the other arguments or lies in one.
net_within() {
  local p="$1" s
  shift
  for s in "$@"; do if [[ "$p" == "$s" || "$p" == "$s"/* ]]; then return 0; fi; done
  return 1
}
# 0 when path $1, followed one link at a time as the kernel does, passes through or ends in one of the other arguments: a
# hop the accounts write can be pointed elsewhere, whatever it points to now. A loop (more than 40 links) leads nowhere.
net_path_through() {
  local rest="$1" at="" c t n=0
  shift
  while [ -n "$rest" ]; do
    c="${rest%%/*}"
    if [ "$c" = "$rest" ]; then rest=""; else rest="${rest#*/}"; fi
    case "$c" in '' | .) continue ;; ..) at="${at%/*}"; continue ;; esac
    ! net_within "$at/$c" "$@" || return 0
    # "other" is all the accounts have. A folder they write holds any name they like, also one that is not there yet.
    if net_within "$at/$c" "${NET_OPEN[@]}" && [ ! -L "$at/$c" ] \
      && [ -n "$(find -H "$at/$c" -maxdepth 0 \( -type d -o -type f \) -perm -o=w 2> /dev/null)" ]; then return 0; fi
    if [ -L "$at/$c" ]; then
      n=$((n + 1))
      [ "$n" -le 40 ] || return 1
      # Read once (net_tool_links knows the tool folders' own). One that cannot be read counts as one that leads there.
      if [ -z "${NET_TO["$at/$c"]+x}" ]; then
        IFS= read -r -d '' t < <(readlink -z -- "$at/$c") || return 0
        NET_TO["$at/$c"]="$t"
      fi
      t="${NET_TO["$at/$c"]}"
      [[ "$t" != /* ]] || at=""
      rest="$t${rest:+/$rest}"
    else
      at="$at/$c"
    fi
  done
  return 1
}
# The places a PATH folder or a link in one may not pass through, into NET_BAD.
net_bad_places() {
  local b r
  NET_BAD=() NET_OPEN=()
  for b in "${NET_LINK_LOOK[@]}"; do
    r="$(readlink -m -- "$b")" || return 1
    NET_OPEN+=("$r")
  done
  for b in "${NET_LINK_BAD[@]}" "$RUNNER_TEMP/home-zforge-agent" "$RUNNER_TEMP/home-zforge-code" "$WORKTREE"; do
    r="$(readlink -m -- "$b")" || return 1
    NET_BAD+=("$r")
  done
}
# No link in the folders "$@" leads, at any hop, to where the accounts write (a relative target and a chain count).
net_tool_links() {
  local links=() i l
  local -A NET_TO=()
  mapfile -d '' -t links < <(bash -c "$NET_RUN" sh "$NET_GONE" -0 "$(printf '%s\n' "$@")" find -P "$@" -maxdepth 1 -type l -printf '%p\0%l\0')
  i=$((${#links[@]} - 1))
  [ "$i" -ge 0 ] && [ "${links[$i]}" = $'FXDONE\n' ] || { echo "::error::the links of the tool folders could not be listed: ${links[*]: -1}"; return 1; }
  unset "links[$i]"
  for ((i = 0; i + 1 < ${#links[@]}; i += 2)); do NET_TO["${links[i]}"]="${links[i + 1]}"; done
  for ((i = 0; i + 1 < ${#links[@]}; i += 2)); do
    l="${links[i]}"
    ! net_path_through "$l" "${NET_BAD[@]}" || { echo "::error::a tool on the PATH is a link to where the network accounts can write: $l"; return 1; }
  done
}
# The folders of the find expression "$@" whose default ACL gives "other" write, a line each: the three permissions and
# the path (escaped as getfacl does). Then FXDONE, or FXFAIL.
net_default_acls() {
  sudo -n bash -c "$NET_RUN" sh "$NET_GONE" -0 "$NET_UNDER" find -P "$@" -exec "$NET_GETFACL" -d -s -p -- {} + |
    awk '/^FXFAIL/ { bad = 1 } bad || $0 == "FXDONE" { print; next } /^# file: / { f = substr($0, 9) } /^other::.w./ { print substr($0, 8, 3) " " f }'
}
# Takes "other" write off the default ACLs of the folders of the find expression "$@", and keeps the rest of them.
net_lock_acls() {
  local list line perm
  list="$(net_default_acls "$@")" || return 1
  [[ "$list" == *FXDONE ]] || { echo "::error::the default ACLs could not be listed: $(head -n 5 <<< "$list" | tr '\n' ' ')"; return 1; }
  [ "$list" != FXDONE ] || return 0
  # -n: the mask stays. A failure here shows in the second listing.
  for perm in rwx rw- -wx -w-; do
    while IFS= read -r line; do
      if [ "${line:0:4}" = "$perm " ]; then printf '%b\0' "${line:4}"; fi
    done <<< "$list" | sudo -n bash -c 'while mapfile -d "" -n 1000 -t p && [ "${#p[@]}" -gt 0 ]; do "$@" "${p[@]}"; done' sh "$NET_SETFACL" -n -m "d:o::${perm/w/-}" -- || true
  done
  list="$(net_default_acls "$@")" || return 1
  [ "$list" = FXDONE ] || { echo "::error::default ACLs still give every account write: $(head -n 5 <<< "$list" | tr '\n' ' ')"; return 1; }
}
# Both ACL tools, by absolute path, run once as the walk runs them. A tool that cannot start fails the way a vanished file
# does, so it is ruled out here.
net_acl_tools() {
  local t
  for t in "$NET_GETFACL" "$NET_SETFACL"; do
    [[ "$t" == /* ]] && sudo -n "$t" --version > /dev/null || { echo "::error::$t does not run under sudo (package acl)"; return 1; }
  done
}
net_lock_tools() {
  local -A mount=()
  local list d r mp type opts me a out n rc i look bad pids t0=$SECONDS t1 t2 t3 NET_UNDER NET_BAD NET_OPEN
  local -A seen=() NET_TO=()
  local skip=("${NET_LOCK_SKIP[@]}" "$RUNNER_TEMP/home-zforge-agent" "$RUNNER_TEMP/home-zforge-code" "$WORKTREE")
  local roots=("${NET_LOCK_ROOTS[@]}") prune=() at=() dirs=()
  net_acl_tools || return 1
  net_bad_places || return 1
  # bash reads an empty entry (a colon at either end, or "::") as the current directory: the work tree.
  for n in PATH ZFORGE_TRUSTED_PATH ZFORGE_STACK_PATH ZFORGE_TOOL_DIRS; do
    d="${!n:-}"
    if [ -n "$d" ] && [[ ":$d:" == *::* ]]; then echo "::error::$n has an empty entry, which is read as the current directory"; return 1; fi
  done
  # A tool folder where the accounts may write could not be closed: refused. (A missing one outside is closed from above.)
  IFS=: read -r -a list <<< "$(net_tool_folders)"
  for d in "${list[@]}"; do
    # The joined string has empty parts where a variable is unset.
    [ -n "$d" ] || continue
    [[ "$d" == /* ]] || { echo "::error::a folder on the PATH is not absolute: $d"; return 1; }
    r="$(readlink -m -- "$d")" || return 1
    if net_within "$r" "${skip[@]}" || net_path_through "$d" "${NET_BAD[@]}"; then echo "::error::a folder on the PATH lies where the network accounts can write: $d"; return 1; fi
    if [ -d "$r" ] && [ -z "${seen[$r]+x}" ]; then seen[$r]=1; dirs+=("$r"); fi
  done
  [ "${#dirs[@]}" -gt 0 ] || { echo "::error::no tool folder was found on the PATH"; return 1; }
  net_tool_links "${dirs[@]}" || return 1
  # Every other disk (/mnt, /opt, ...); the last line of a mount point is the one in force.
  while read -r _ mp type opts _; do
    printf -v mp '%b' "$mp"
    case "$type" in
      proc | sysfs | devtmpfs | devpts | cgroup | cgroup2 | securityfs | debugfs | tracefs | mqueue | hugetlbfs | pstore | bpf | fusectl | configfs | autofs | binfmt_misc | rpc_pipefs | nsfs | efivarfs) mount[$mp]=skip ;;
      *) if [[ ",$opts," == *,ro,* ]]; then mount[$mp]=skip; else mount[$mp]=look; fi ;;
    esac
  done < "$NET_MOUNTS" || return 1
  # A mount is tested against the places above only, never against a read-only mount found in this loop: a writable mount
  # below one (/usr) is searched, whatever the order of the loop.
  local fixed=("${skip[@]}")
  for mp in "${!mount[@]}"; do
    [ "$mp" != / ] || continue
    ! net_within "$mp" "${fixed[@]}" || continue
    if [ "${mount[$mp]}" = skip ]; then skip+=("$mp"); elif [ -d "$mp" ]; then roots+=("$mp"); fi
  done
  for d in "${skip[@]}"; do prune+=(-path "$d" -o); done
  NET_UNDER="$(printf '%s\n' "${roots[@]}")"
  at=("${roots[@]}" -xdev -ignore_readdir_race \( "${prune[@]}" -false \) -prune -o ! -type l ! -type s ! -type b ! -type c)
  t1=$SECONDS
  net_lock_acls "${at[@]}" -type d || return 1
  t2=$SECONDS
  me="$(id -un)"
  # Its exit status says nothing that the three looks below do not.
  sudo -n find -P "${at[@]}" -perm -o=w \( -user "$NET_LOCK_FROM" -exec chown -h -- "$me" {} + -o -true \) -exec chmod o-w -- {} + || true
  t3=$SECONDS
  # The three looks only read, so they run at the same time. Their output goes to a folder of the runner's user alone (700).
  # Each is waited for by its pid, also after one failed; its status and its whole output must be good.
  look="$(mktemp -d "$RUNNER_TEMP/look.XXXXXX")" || return 1
  # As root: also what an account can reach by name in a folder it cannot list.
  sudo -n bash -c "$NET_RUN" sh "$NET_GONE" 5 "$NET_UNDER" find -P "${at[@]}" -perm -o=w -print > "$look/root" &
  pids=("$!")
  # As each account (-writable asks access(2), so ACLs count), after a check that it is in no other group.
  for a in zforge-code zforge-agent; do
    sudo -n -u "$a" -- bash -c 'g="$(id -Gn)"; [ "$g" = "$1" ] || { echo "groups: $g"; exit 0; }; shift; exec bash -c "$@"' sh "$a" "$NET_RUN" sh "$NET_GONE|Permission denied" 5 "$NET_UNDER" find -P "${at[@]}" -writable -print > "$look/$a" &
    pids+=("$!")
  done
  bad="" i=0
  for a in root zforge-code zforge-agent; do
    rc=0
    wait "${pids[i]}" || rc=$?
    i=$((i + 1))
    out="$(cat -- "$look/$a")" || rc=1
    if [ "$rc" -eq 0 ] && [ "$out" = FXDONE ]; then continue; fi
    bad=1
    if [ "$a" = root ]; then echo "::error::still writable by every account: $(tr '\n' ' ' <<< "$out")"
    else echo "::error::the account $a is in another group or can still write: $(tr '\n' ' ' <<< "$out")"; fi
  done
  rm -rf -- "$look"
  echo "network limit, seconds per part: tool folders $((t1 - t0)), default ACLs $((t2 - t1)), repair $((t3 - t2)), the three looks together $((SECONDS - t3))"
  [ -z "$bad" ]
}
# The folders that are mounted read-only before the search, so that it can leave them out: nobody writes there. What zforge
# mounted is in $NETD/system, for the deploy job (net_open_system).
NET_SYSTEM=(/usr /opt)
# Never fails the set-up: what /proc/self/mounts does not call read-only is searched, as before.
net_close_system() {
  local d mp there warn='::warning::a system folder could not be made read-only, so the search takes longer:'
  : > "$NETD/system" || return 0
  for d in "${NET_SYSTEM[@]}"; do
    [ -d "$d" ] || continue
    there=""
    while read -r _ mp _; do
      printf -v mp '%b' "$mp"
      [ "$mp" != "$d" ] || there=1
    done < "$NET_MOUNTS" || continue
    # A mount of its own that zforge did not make is left as it is.
    [ -z "$there" ] || continue
    sudo -n mount --rbind "$d" "$d" || { echo "$warn $d"; continue; }
    # Not written down: not made read-only, or the deploy job would never open it again.
    printf '%s\n' "$d" >> "$NETD/system" || { echo "::warning::$d could not be written down"; continue; }
    sudo -n mount -o remount,bind,ro "$d" || echo "$warn $d"
  done
}
# Before the deploy command, which may install: with no process of either account left, the folders zforge mounted are
# writable again (as the image made them). 1 when that could not be done.
net_open_system() {
  net_active || return 0
  local a d mp opts last sys=()
  for a in zforge-agent zforge-code; do net_kill "$a" || return 1; done
  NET_OPENED=1
  # No file: the set-up mounted nothing.
  [ -e "$NETD/system" ] || return 0
  mapfile -t sys < "$NETD/system" || return 1
  for d in "${sys[@]}"; do
    last=""
    while read -r _ mp _ opts _; do
      printf -v mp '%b' "$mp"
      [ "$mp" != "$d" ] || last="$opts"
    done < "$NET_MOUNTS" || return 1
    [[ ",$last," == *,ro,* ]] || continue
    sudo -n mount -o remount,bind,rw "$d" || return 1
  done
}
# The accounts' home template without the Rust toolchain and .NET, which are most of its size: made in the new folder $1
# (root's). .rustup is a link to the image's, which the accounts cannot write through (a dependency may compile Rust). 1 when
# the whole template must be used: a file name on the branch or on the default branch shows Rust or .NET, or the names
# cannot be read, or the copy or the link failed. Only names are read (-z: git quotes no name).
NET_SKEL=/etc/skel
net_skel() {
  local to="$1" names rc=0
  names="$(mktemp "$RUNNER_TEMP/names.XXXXXX")" || return 1
  { tgit ls-tree -r -z --full-tree --name-only HEAD && tgit ls-tree -r -z --full-tree --name-only "$BASE_SHA"; } > "$names" || { rm -f -- "$names"; return 1; }
  LC_ALL=C grep -zE '(^|/)(Cargo\.toml|rust-toolchain(\.toml)?|global\.json|[^/]*\.(csproj|fsproj|vbproj|sln|slnx))$' "$names" > /dev/null || rc=$?
  rm -f -- "$names"
  # 1: no such name. 0: one was found. Anything else: grep could not tell.
  [ "$rc" -eq 1 ] || return 1
  sudo -n mkdir -m 755 -- "$to" || return 1
  sudo -n find "$NET_SKEL" -mindepth 1 -maxdepth 1 ! -name .rustup ! -name .dotnet -exec cp -a -t "$to" -- {} + &&
    { [ ! -d "$NET_SKEL/.rustup" ] || sudo -n ln -s "$NET_SKEL/.rustup" "$to/.rustup"; } && return 0
  sudo -n rm -rf -- "$to" || true
  return 1
}
# The deploy step's call, before the deploy command (here, not in the workflow file, which has a size limit).
net_open_for_deploy() {
  net_open_system && return 0
  stopped "the system folders of the runner could not be made ready for the deploy command" "$(try_again)" "Nothing was deployed."
  exit 1
}
net_setup_run() {
  local m="$1" u h hosts t0 t1 skel="$RUNNER_TEMP/zforge-skel" from=()
  mkdir -p -- "$NETD" && chmod 755 "$NETD" || return 1
  printf '%s\n' "$m" > "$NETD/mode" || return 1
  : > "$NETD/deps" && : > "$NETD/tests" || return 1
  read -r -a hosts <<< "${ZFORGE_NET_DEPS:-}"
  for h in "${hosts[@]}"; do [[ "$h" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || return 1; printf '%s\n' "$h" >> "$NETD/deps"; done
  read -r -a hosts <<< "${ZFORGE_NET_TESTS:-}"
  for h in "${hosts[@]}"; do [[ "$h" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || return 1; printf '%s\n' "$h" >> "$NETD/tests"; done
  : > "$NETD/agent" || return 1
  read -r -a hosts <<< "${ZFORGE_NET_AGENT:-}"
  for h in "${hosts[@]}"; do [[ "$h" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || return 1; printf '%s\n' "$h" >> "$NETD/agent"; done
  t0=$SECONDS
  if net_skel "$skel"; then from=(-k "$skel"); fi
  for u in zforge-agent zforge-code; do
    sudo -n useradd -m "${from[@]}" -d "$RUNNER_TEMP/home-$u" -s /usr/sbin/nologin "$u" || return 1
    sudo -n chmod 700 "$RUNNER_TEMP/home-$u" || return 1
    # No cron or at job for the accounts (one would outlive the step that started it).
    sudo -n tee -a /etc/cron.deny <<< "$u" > /dev/null || return 1
    sudo -n tee -a /etc/at.deny <<< "$u" > /dev/null || return 1
  done
  [ "${#from[@]}" -eq 0 ] || sudo -n rm -rf -- "$skel" || return 1
  # The one grant the accounts need to reach the work tree and the tools (N4); execute only, nothing readable.
  sudo -n chmod o+x "$NET_RHOME" || return 1
  # Before any code of the pull request runs.
  t1=$SECONDS
  net_close_system
  echo "network limit, seconds: accounts $((t1 - t0)), read-only system folders $((SECONDS - t1))"
  net_lock_tools || return 1
  net_close || return 1
  net_rules iptables "$m" || return 1
  net_rules ip6tables "$m" || return 1
  net_phase none || return 1
  net_agent_phase || return 1
  net_proxy_start || return 1
}
# The set-up step: accounts, rules, proxy. Any failure stops before repository code, and says so.
net_setup() {
  export ZFORGE_NET=on
  case "${ZFORGE_NET_MODE:-}" in report | enforce) ;; *) echo "::error::ZFORGE_NET_MODE is not report or enforce"; net_stop ;; esac
  local rc=0
  net_no_submodules tgit HEAD || rc=$?
  if [ "$rc" -eq 1 ]; then echo "::error::zforge does not support submodules while the network limit is on"; stopped "the branch holds a git submodule" "remove it, or set \`network.mode\` to \`off\` in \`zforge.yaml\` on the default branch. Then comment \`/zforge\`." "zforge does not support submodules (git calls the entry a gitlink) while the network limit is on. [run log]($RUN_URL)"; exit 1; fi
  [ "$rc" -eq 0 ] || net_stop
  net_keep || net_stop
  net_setup_run "$ZFORGE_NET_MODE" || net_stop
  { echo "ZFORGE_NET=on"; echo "ZFORGE_NET_MODE=$ZFORGE_NET_MODE"; } >> "$GITHUB_ENV" || net_stop
}
net_resume
