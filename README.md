# CIM: Annual cost comparison

First prototype for the university project **Challenges in Information Management**.
It compares the steady-state annual costs of a decentral AI-supported process with delivery through a central GBS service.

## Scope

Six inputs: current FTE, automation rate, annual personnel cost per FTE locally and in the GBS, and total annual AI operating costs for each option.

The page shows the current process as a baseline, remaining FTE, annual personnel and AI costs, and the difference from the baseline. It highlights the lowest annual cost, including the current process. Equal costs are shown as a tie.

This version has no NPV, rollout model, hybrid scenario, LLM catalog, qualitative scoring, multi-unit allocation or saved cases.

## Run

There are no third-party dependencies and no build step. From this folder, run:

```sh
python3 -m http.server 5174 --bind 127.0.0.1
```

Open http://127.0.0.1:5174 in a browser. Use a local web server because JavaScript modules may be blocked when opening HTML directly from disk. Reloading resets the inputs to the example.

To run the calculation tests with Node.js 20 or newer:

```sh
npm test
```

## Calculation

```text
Remaining FTE = current FTE × (1 − automation rate / 100)
Current annual cost = current FTE × local full cost per FTE
Decentral annual cost = remaining FTE × local full cost per FTE + decentral AI cost
GBS annual cost = remaining FTE × GBS full cost per FTE + central AI cost
Annual savings = current annual cost − cost of the option
```

Amounts are rounded to cents. Automation is identical in both options. Freed capacity is assumed to turn fully into personnel savings; fractional FTE are allowed. All remaining work is local in Decentral and delivered at GBS labour cost in Central. The baseline excludes the proposed AI costs.

Setup, relocation, severance, ramp-up, extra human review and time value of money are excluded. This is a cost comparison, not a complete investment decision. The example inputs are illustrative and are not calibrated to the larger modeler's Excel reference case.

## Files

- `index.html`: page and six input fields.
- `styles.css`: layout and appearance.
- `model.js`: input validation and calculation.
- `app.js`: reads the form and updates the results.
- `tests/model.test.js`: arithmetic and boundary cases.

## Commit your changes

Inspect the files and changes before committing. For newly created files, `git diff` is empty until they are staged; use the editor to review them and `git diff --cached` after staging.

```sh
git status
git add index.html styles.css model.js app.js package.json tests/model.test.js README.md .gitignore
git diff --cached
git commit -m "Add annual cost comparison for decentral and GBS"
git push -u origin main
```

Git uses the configured `user.name` and `user.email` for the commit author. For GitHub to link the commit to your account, use an email address associated with that account. The author of a commit and the tools used to prepare its content are separate things.
