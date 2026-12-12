import { notebook } from "./notebook.mjs";

function observations(columns, rows, commands) {
  // Leave a student's open dataset intact in the full Console and desktop statistical package.
  return [
    "preserve",
    "clear",
    "input " + columns.map((c) => "double " + c).join(" "),
    ...rows.map((r) => r.join(" ")),
    "end",
    ...commands,
    "restore",
  ].join("\n");
}

function exercise(room, values, out, lesson) {
  const [a, b] = values;
  const dotSeries = out.plot.series.filter((s) => s.type === "dots");
  const dots = dotSeries.flatMap((s) =>
    s.points.map(([x, y]) => [x, y, s.color]),
  );
  const data = (commands) => observations(["x", "y", "group"], dots, commands);
  const display = (label, expression) => `display "${label} = " ${expression}`;
  switch (room.id) {
    case "least-squares":
    case "leverage":
      return data([
        "regress y x",
        ...(room.id === "least-squares"
          ? ['display "Minimum SSE = " e(rss)']
          : []),
      ]);
    case "anova":
      return data(["regress y i.group", 'display "Between/within F = " e(F)']);
    case "randomize":
      return data([
        "regress y group",
        'display "Difference in means = " _b[group]',
      ]);
    case "ranks":
      return data(["correlate x y", "spearman x y"]);
    case "regression-mean":
      return data(["summarize x y if group == 1"]);
    case "collider":
      return data([
        "count if group == 1",
        "if r(N) > 1 {",
        "correlate x y if group == 1",
        "}",
      ]);
    case "trim":
      return data(["summarize x", "summarize x if group == 0"]);
    case "bandwidth": {
      const peak = out.plot.series[0].points.reduce((p, q) =>
        q[1] > p[1] ? q : p,
      );
      return data([
        `* Evaluate the Gaussian kernel at the tallest plotted grid point, x = ${peak[0]}.`,
        `generate double contribution = normalden((${peak[0]}-x)/${a})/${a}`,
        "summarize contribution",
        'display "Peak grid density = " r(mean)',
      ]);
    }
    case "bootstrap":
      return observations(
        ["x"],
        out.sample.map((x) => [x]),
        [
          "summarize x",
          'display "Conditional bootstrap SE = " r(sd)*sqrt((r(N)-1)/r(N))/sqrt(r(N))',
        ],
      );
    case "ci-proportion": {
      const n = a + b;
      if (!n) return 'display "No observations"';
      const z = "invnormal(0.975)",
        p = `(${a}/${n})`,
        denominator = `(1+${z}^2/${n})`;
      const center = `((${p}+${z}^2/(2*${n}))/${denominator})`;
      const radius = `(${z}*sqrt(${p}*(1-${p})/${n}+${z}^2/(4*${n}^2))/${denominator})`;
      return [
        display("Wilson lower", center + "-" + radius),
        display("Wilson upper", center + "+" + radius),
      ].join("\n");
    }
    case "permutation": {
      const vals = [0, 1, 2, 3, a, 1 + a, 2 + a, 3 + a],
        assignments = [];
      for (let i = 0; i < 5; i++)
        for (let j = i + 1; j < 6; j++)
          for (let k = j + 1; k < 7; k++)
            for (let l = k + 1; l < 8; l++)
              assignments.push([vals[i] + vals[j] + vals[k] + vals[l]]);
      return observations(["treated_sum"], assignments, [
        `generate double difference = (2*treated_sum-(12+4*${a}))/4`,
        `count if abs(difference) >= ${a}`,
        'display "Exact randomization p = " r(N)/70',
      ]);
    }
    case "union":
      return display("P(A or B)", `0.45+0.35-${a}/100`);
    case "survival":
      return display(
        "Survival at time 8",
        [2, 4, 6, 8].map((t, j) => `(1-1/(${6 - j}-(${a}<${t})))`).join("*"),
      );
    case "entropy":
      return display(
        "Entropy in bits",
        a === 0 || a === 100
          ? "0"
          : `-(${a}/100*ln(${a}/100)+(1-${a}/100)*ln(1-${a}/100))/ln(2)`,
      );
    case "prediction":
      return display(
        "Mean-response half-width",
        `invnormal(0.975)*sqrt(1/${b}+(${a})^2/(4*${b}*(${b}+1)/(3*(${b}-1))))`,
      );
    case "peeking":
      return observations(
        ["look", "ever", "final_only"],
        out.plot.series[0].points.map(([n, p], i) => [
          n,
          p,
          out.plot.series[1].points[i][1],
        ]),
        ["generate double excess = ever-final_only", "list in l"],
      );
    case "validation": {
      const rows = out.trainingErrors.map(([y, fit]) => [y, fit]);
      return observations(["observed", "fitted"], rows, [
        "generate double loss = (observed-fitted)^2",
        "summarize loss",
        'display "Training MSE = " r(mean)',
      ]);
    }
    default:
      return display(lesson.label, lesson.expression);
  }
}
export function doFile(room, values, seed, result) {
  const lesson = notebook(room, values);
  return [
    "* Probability Flubber | " + room.name,
    "* " + room.concept,
    "* " +
      room.knobs.map((k, i) => k.label + " = " + values[i]).join(", ") +
      " | seed " +
      seed,
    "* " + lesson.explanation,
    "",
    exercise(room, values, result, lesson),
    "",
  ].join("\n");
}
