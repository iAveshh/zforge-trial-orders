# Say in the README that this is a trial app (issue-219, #219)

## Problem
The README does not say that the app is a trial. A reader could take it for a finished product.

## Goals
- A reader of the README sees directly under the title that this is a trial app.
- The sentence stands on its own, apart from the description of the app.
- The rest of the README reads as before.

## Non-goals
- No change to the app, its pages or its API.
- No change to other documents or to other parts of the README.

## Design
Change one file, `README.md`. Add the sentence `This is a trial app.` as its own paragraph. It goes between the title `# Order desk` and the paragraph that describes the app, with a blank line on each side. No code, settings, data or dependencies change.

## Alternatives
- Put the sentence at the start of the description paragraph. It is also under the title, but it is easier to miss.
- Add "(trial)" to the title. The ticket asks for a sentence, and the title should stay as it is.

## Acceptance criteria
1. The README has the sentence "This is a trial app." directly under its title, with only a blank line between them.
2. No file of the product other than the README changes.

## Risks and rollback
The risk is very low, because only documentation changes. To roll back, revert the commit.
## Assumptions
- "Directly under its title" means the first paragraph after the title.
- The ticket says it only checks that zforge can sign in to Claude, and is closed after the spec. This spec is still written in full, and a person decides whether to approve or close.

## Open questions
None.
