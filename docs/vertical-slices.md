# Vertical slices

A slice starts from a learner’s intent and includes the screens where they start, make a decision, see the outcome, and return to other work. [Flows](flows.md) and [views](views.md) remain the full inventory. The first five slices run in one Vite app, using one illustrative fencing investigation and browser-local state.

| Slice | Connected views | Review outcome |
| --- | --- | --- |
| Study and synthesize · F01, F03, F04, F10, F11 | Workspace → discussion → source inspector → item creation review → item discussion → synthesis → item list | Ask a question and save a takeaway without creating an item. Try an optional prediction and transfer question. If creating an item, reopen the intended tab, review a synthesis, and pause and resume it. Retry a sample interrupted turn without re-entering the question. |
| Specify and revise · F04, F05 | Item → design and estimator → proposal comparison → version history → properties | Accept a revision, reject another, and try saving against the previous base. Resolve the stale proposal and confirm that earlier accepted content is still inspectable. |
| Experiment and evaluate · F06, F07 | Item experiments or Lab → brief editor → export → manifest review → run detail → linked property | Export the saved spec revision, try an unresolved manifest, attach the sample run, and review the failed hypothesis. Revise the design and find the older run from the current property. |
| Build and review gates · F08, F09 | Item Build → project handoff → pinned package export → acceptance gates → exact run → operational limits | Link the sample implementation, review the stale-write gate against its matching fixture, and see that recovery and soak remain unassessed. Try another project revision to check that it cannot inherit that verdict. |
| Recover a source · F02, F12 | Library → reading record → failed extraction → pasted recovery → source inspector → discussion citation | Confirm a reading-status change, recover a passage, and explicitly bring it to the discussion. The original citation still opens its original excerpt. |
| Access and data management · F13, F14 | Sign-in/return → workspace → account and AI configuration; import preview → reconciliation → result; export and deletion impact | Planned. Resume after an expired session without losing context. Make duplicate import outcomes and shared-source consequences visible. |
| Reuse and runner intake · F15, F16 | Library mechanism/reference → related work; runner settings → submission history → evidence review | Planned follow-on slices. Navigate from a claim to its evidence. Review a run with approved scope and exact-version references. |

A slice is ready for interaction review when the entry, outcome, recovery state and return path work together. This prototype exercises those paths with selected fixtures. Extend coverage against the full view inventory during iteration, including empty and loading states, source type variants, and access recovery. Model, storage, migrations, API, and authenticated integrations are later stages.

## Astra UX review

Astra reviewed the implemented journeys and flow documents from the perspective of a learner practicing engineering judgment.

| Finding | Prototype response |
| --- | --- |
| The opening answer could spoil the exercise, and saving insight required creating an item. | Keep Q&A first, offer a separate optional prediction and reveal exercise, and let the learner save a discussion takeaway. Use the distinction between granting and accepting a token as a transfer question. |
| The fixture outcome could look like a verdict on a learner’s edited brief. The replay omitted the event that made token 1 stale at the destination. | Identify the fixture’s hypothesis and criterion, show the ordered destination events, and let the learner record their interpretation. In the design view, compare a grant-only history with an accepted-write history. |
| Creating an item from Design or Build lost the requested view. Recovered text lacked a direct and explicit route into discussion. | Preserve the requested tab through creation, return from discussion to the active artifact, and attach a recovered passage explicitly while preserving the original citation. |

During review, ask whether the learner can explain the mechanism, state the assumption that limits the guarantee, and propose a case that could falsify it. Use a study-only session to check that this practice feels worthwhile without promoting the reading into an item.

## AI-configured widget prototype

In Discussion, open **Send a widget example**. The examples replay fixture replies that use the same renderer as the Design view. Widget interactions are saved separately for each chat block or artifact instance. Compare grant-only and accepted-write histories, find the worker count where accepted throughput plateaus, or submit a prediction and reveal hints when ready. The unsupported simulator example shows how the answer stays readable with a text summary.

Astra’s component review found four issues. Example actions now keep the learner’s chat draft. Sending or retrying moves keyboard focus to the new reply so the next Tab can enter its controls. The worker slider has a direct accessible label. The estimator distinguishes spare capacity from saturation and exposes both offered load and estimated accepted throughput.

## Responsive acceptance

Use CSS viewport sizes as layout test cases. The exact viewport varies with browser chrome, zoom, orientation and display scaling.

| Device | Representative viewport | Expected interaction |
| --- | --- | --- |
| iPhone | 390 or 393 px wide in portrait, with an additional 320 px check | Stacked panels, wrapped navigation, readable labels and touch-sized actions. No page-wide horizontal overflow. Composer and primary action remain reachable with an on-screen keyboard. |
| iPad mini | 744 px wide in portrait and 1133 px wide in landscape | Switch between discussion and artifact tabs while retaining the chat draft and item context. Keep controls usable with touch and a hardware keyboard. |
| 13-inch MacBook Pro | 1280 px wide with 800 px of height | Keep discussion and active artifact side by side. Preserve keyboard focus visibility and allow vertical scrolling when an editor is taller than the viewport. |
| Apple Studio Display | 2560 px wide | Give both panes room while bounding panel and text widths. Keep the same routes and tab order as on a laptop. |

For each slice, follow the complete path at a narrow and wide viewport. Resize or rotate while carrying a discussion draft, follow a citation back to the originating tab, and check that touch targets remain reachable. Browser emulation covers layout and interaction. Physical-device checks should exercise Safari, orientation changes, browser zoom and the iOS keyboard during the next review.
