import { applied } from "./applied.mjs";
import { shapes } from "./shapes.mjs";
import { chance } from "./chance.mjs";
import { sampling } from "./sampling.mjs";
import { inference } from "./inference.mjs";
import { relationships } from "./relationships.mjs";
import { design } from "./design.mjs";
import { dependence } from "./dependence.mjs";
import { families } from "./families.mjs";
import { models } from "./models.mjs";
import { galton } from "./galton.mjs";
import { foundations } from "./foundations.mjs";
import { advanced } from "./advanced.mjs";
const other = (...ids) => ids.map((id) => advanced.find((e) => e.id === id));
const extra = (...ids) => ids.map((id) => foundations.find((e) => e.id === id));
export const wings = [
  {
    name: "Shape & spread",
    labs: [
      ...shapes,
      ...extra("degrees-freedom", "robust"),
      ...other("bandwidth"),
    ],
  },
  {
    name: "Probability",
    labs: [galton, ...chance, ...extra("union", "monte-carlo")],
  },
  { name: "Distribution families", labs: families },
  {
    name: "Sampling",
    labs: [...sampling, ...other("clusters", "allocation", "missingness")],
  },
  {
    name: "Inference",
    labs: [
      ...inference,
      ...extra("ci-proportion", "welch"),
      ...other("peeking", "pooling", "predictive"),
    ],
  },
  {
    name: "Relationships",
    labs: [...relationships, ...other("ranks", "vif", "agreement")],
  },
  { name: "Study design", labs: [...design, ...extra("did")] },
  { name: "Time & selection", labs: dependence },
  {
    name: "Statistical models",
    labs: [...models, ...other("validation", "calibration")],
  },
  { name: "Applied econometrics", labs: applied },
];
export const labs = wings.flatMap((w) => w.labs);
export const byId = new Map(labs.map((l) => [l.id, l]));
