<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Compute invoice and quotation amount-column widths with the shared pure sizing helper and browser font measurements; reuse those pixel widths in print so each document fits its actual figures without altering other templates.
- Persist only the explicit page-margin lock in browser storage after hydration; shared settings restore its exact top/left/right values across document dialogs without changing unlocked defaults.
