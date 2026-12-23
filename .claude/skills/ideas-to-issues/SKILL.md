---
name: ideas-to-issues
description: Turn a list of ideas, feedback or review notes into separate TierMaker GitHub issues, one per independent outcome. Use when the owner pastes ideas or feedback and asks to file them ("fais des issues", "crée les tickets").
---

# Turn ideas into issues

## 1. Split

- One issue per outcome that can be built, tested and reviewed on its own. Merge duplicates; split an item that mixes two outcomes.
- Before filing a feature, check whether an existing feature already does it (keyboard shortcuts, the cover menu, list settings, duplicating a list, the *Share* menu, the imports, adding by hand). If it does, answer with how to do it instead of filing it.
- Check `docs/decisions/`: an idea already rejected is answered with the decision, unless it brings new evidence.
- Search the open and closed issues for each one (`gh api -X GET search/issues -f q='repo:Vagharlix/TierMaker <terms>'`); comment on an existing issue instead of opening a duplicate.

## 2. Write each issue

The four sections of `.github/ISSUE_TEMPLATE/issue.md`, in English:

- **What is your problem?** The situation on the site, concretely.
- **Debug log** The version, browser and list category when known; otherwise "Not applicable (feature request)".
- **Why is it a problem?** What it prevents.
- **What is your ideal solution?** The expected behavior; name the files concerned when known.

Title: a short statement of the outcome, sentence case. Label `bug` or `enhancement` (and `accessibility` when it applies).

Never write the owner's name or other personal details in a title, a body or a comment.

## 3. File and report

- Create them with `gh api repos/Vagharlix/TierMaker/issues -f title=… -f body=… -f 'labels[]=…'`.
- Reply to the owner in French with the list of issues (number, title, link) and the items not filed, with the reason.
