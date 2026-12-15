# CIM: Annual cost and NPV comparison

First prototype for the university project **Challenges in Information Management**.
It compares the annual costs and net present value (NPV) of a decentral AI-supported process with delivery through a central GBS service.

## Scope

Fourteen inputs: number of units, FTE per unit, automation rate, substitution buffer, minimum team per local unit and in the GBS pool, annual personnel cost per FTE locally and in the GBS, total annual AI operating costs and initial investments for each option, horizon and discount rate.

The page shows the current process as a baseline, the people released in each option, annual personnel and AI costs, annual savings and NPV. It highlights the highest NPV, including keeping the current process at NPV zero. The cheapest annual option is shown separately because a higher initial investment can reverse the ranking. Equal NPVs are shown as a tie.

Two charts show the annual cost composition and cumulative discounted cash flow. An expandable table provides the actual year-by-year cash flows. The charcoal/yellow layout is inspired by the EY case context; no EY logo or proprietary font is used.

This version has no rollout model, hybrid scenario, LLM catalog, qualitative scoring, multi-unit allocation or saved cases.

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
Total FTE = units × FTE per unit
Needed FTE = max(FTE × (1 − automation rate / 100) × (1 + substitution buffer / 100), minimum team)
Released, decentral = units × round down(FTE per unit − needed FTE per unit)
Released, GBS = round down(total FTE − total needed FTE)
Current annual cost = total FTE × local full cost per FTE
Decentral annual cost = (total FTE − released, decentral) × local full cost per FTE + decentral AI cost
GBS annual cost = (total FTE − released, GBS) × GBS full cost per FTE + central AI cost
Annual savings = current annual cost − cost of the option
NPV = − initial investment + Σ (annual savings / (1 + discount rate / 100)^year)
```

Amounts are rounded to cents. Automation is identical in both options. The remaining team keeps a substitution buffer for vacation and sickness (15% by default, as in the Excel model `Inp_General!C25` [EY]). Each local unit keeps at least 1 FTE and the GBS pool at least 2 FTE by default, for exceptions and human review (Excel model `Inp_General!C26` and `C27`, own assumptions [A]). Only whole people beyond that can be released. In Decentral each unit rounds down on its own, so fractions of a position stay unused. In the GBS the freed capacity of all units is pooled and rounded down once, as agreed with EY. All units have the same staffing. All remaining work is local in Decentral and delivered at GBS labour cost in Central. The baseline excludes the proposed AI costs.

The investment is paid at year 0. Constant annual savings arrive at the end of each year from 1 through the selected horizon (1–15 whole years). The current process has no incremental investment or savings and therefore an NPV of zero. Discounting at 0% is supported. There is no terminal value. Discounted flows are summed at full precision before rounding NPV to cents; the final point on the cash-flow chart reconciles to the displayed NPV.

Include setup, relocation and severance in each initial investment input as relevant. They are not estimated separately. Ramp-up, extra human review, inflation and tax are excluded. This is a simplified financial comparison, not a complete investment decision. The example inputs are illustrative and are not calibrated to the larger modeler's Excel reference case.

## Files

- `index.html`: page and ten input fields.
- `styles.css`: layout and appearance.
- `model.js`: input validation and calculation.
- `app.js`: reads the form and updates the results.
- `charts.js`: cost bars and the cash-flow chart, without a chart library.
- `tests/model.test.js`: arithmetic and boundary cases.

## Commit your changes

Inspect the files and changes before committing. New files appear in `git status`; use the editor to review them. `--no-pager` shows the diff directly in the terminal.

```sh
git status
git add index.html styles.css model.js app.js charts.js package.json tests/model.test.js README.md
git --no-pager diff --cached
git commit -m "Add NPV and update comparison layout"
git push
```

Git uses the configured `user.name` and `user.email` for the commit author. For GitHub to link the commit to your account, use an email address associated with that account. The author of a commit and the tools used to prepare its content are separate things.
