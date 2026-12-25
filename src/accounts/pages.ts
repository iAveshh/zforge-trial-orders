import { html, type Html } from '../web/html.js';
import { layout } from '../web/layout.js';

/** The sign-in form. Plain HTML, no script. A failed sign-in is answered by the error page. */
export function signInPage(): Html {
  return layout(
    'Sign in',
    html`<form class="fields" method="post" action="/sign-in">
      <label>Email <input name="email" type="email" autocomplete="username" required /></label>
      <label>Password <input name="password" type="password" autocomplete="current-password" required /></label>
      <button type="submit">Sign in</button>
    </form>`,
  );
}
