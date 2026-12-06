# AP Microeconomics question audit

The inherited December 5 edition contains 1,316 items in 144 families. The response service already supports adaptive practice, diagnostic withholding, hints, confidence, and review across courses. AP Micro has 50 numeric families with 24 parameterizations each, 92 standalone multiple-choice items with three distractors each, and two multipart families with 12 variants each.

| Unit | Families | Distinct topic codes | Numeric | Multiple choice | Multipart |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 25 | 6 | 168 | 18 | 0 |
| 2 | 41 | 9 | 408 | 23 | 12 |
| 3 | 28 | 7 | 264 | 17 | 0 |
| 4 | 18 | 5 | 72 | 14 | 12 |
| 5 | 12 | 4 | 120 | 7 | 0 |
| 6 | 20 | 5 | 168 | 13 | 0 |

I counted the rendered bank from `buildBank()` and grouped by unit, format, family, and topic. The multiple-choice count measures prompts. The numeric count includes alternative parameter values. Some numeric variants change the givens while preserving the answer. For example, the midpoint elasticity in every inherited variant is one. Recalling the answer would look like learning across variants.

The questions contain economic explanations and some include static figures. The inherited Micro families lack the Macro teaching record, including a question-specific three-step hint ladder and feedback tied to the selected distractor. Existing curve figures do not ask students to manipulate firm costs, taxes, external costs, or monopoly price and output. The first priority for those tasks is to couple the economic quantities correctly. Raising fixed cost changes average total cost and profit but leaves marginal cost alone. A tax creates two prices. Monopoly price is read from demand at the output where marginal revenue equals marginal cost.

To reproduce the baseline, use commit `8ed2eaa1`, import `buildBank` from `src/lib/econ-practice/index.mjs`, and filter on `course === 'ap-micro'`. The former bank and all recorded responses must remain interpretable under their original version.

## December 6 implementation and checks

The new edition contains 1,344 Micro items in 148 families. All 1,316 inherited items retain their original IDs and skill keys, and receive three hints, worked feedback and misconception tags. The 276 incorrect alternatives have individual explanations keyed to their actual option text. Separate from the inherited bank, 28 graded point-placement tasks cover firm costs, the tax wedge and surplus, a production externality, and single-price monopoly. Students can enter coordinates by keyboard or click the diagram. Partial credit distinguishes the quantity, the price or unit cost, and the point label. Changing the parameter of one graph does not count as a new economic context for mastery.

Independent tests parse 50,000 numeric prompts (1,000 settings for each of the 50 numeric families). The 28 graded graph keys are checked against total-cost derivatives, changes in total surplus, external-cost accounting and profits at neighboring quantities. Each exploratory graph has its schedules and outcomes in tables. The Unit 5 research exercise uses the two states’ observed employment means in Table 3 of Card and Krueger (1994). Students calculate a comparison and examine the assumption required to interpret it as an effect of policy.
