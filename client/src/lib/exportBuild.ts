import { BrickSetData, colorLabel } from "@shared/brick";

function cell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function downloadBuildCsv(data: BrickSetData, title: string): void {
  const rows: Array<Array<string | number>> = [
    ["Manus Brick Race build", title],
    ["Pieces", data.bricks.length],
    ["Steps", data.steps.length],
    ["Colours", data.parts.length],
    ["Grid", `${data.grid.w} x ${data.grid.d} x ${data.grid.h}`],
    [
      "Baseplate",
      data.baseplate ? `${data.baseplate.w} x ${data.baseplate.d} ${colorLabel(data.baseplate.color)}` : "none",
    ],
    [],
    ["Step", "Step title", "Colour", "Pieces", "Brick IDs"],
    ...data.steps.map((step) => [
      step.index + 1,
      step.title,
      colorLabel(step.color),
      step.brickIds.length,
      step.brickIds.join(" "),
    ]),
    [],
    ["Part colour", "Count"],
    ...data.parts.map((part) => [colorLabel(part.color), part.count]),
  ];

  const csv = rows.map((row) => row.map(cell).join(",")).join("\r\n");
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  link.href = url;
  link.download = `brick-race-${slug || "build"}-parts.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
