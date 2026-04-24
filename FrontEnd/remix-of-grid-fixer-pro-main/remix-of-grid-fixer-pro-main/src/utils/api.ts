const BASE_URL = import.meta.env.VITE_API_URL || "https://atharva9605-omr-scanner.hf.space";

export async function gradeFile(file: File, applyAlignment = true, returnOverlay = false) {
  const form = new FormData();
  form.append("file", file);
  form.append("apply_alignment", String(applyAlignment));
  form.append("return_overlay", String(returnOverlay));

  const res = await fetch(`${BASE_URL}/grade`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`Grade failed: ${text}`);
  }
  return res.json();
}



export async function scoreResults(
  file: File,
  answerKey: Record<string, string[]>,
  template: string,
  applyAlignment = true
) {
  const form = new FormData();
  form.append("file", file);
  form.append("answer_key", JSON.stringify(answerKey));
  form.append("template", template);
  form.append("apply_alignment", String(applyAlignment));

  const res = await fetch(`${BASE_URL}/score`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`Score failed: ${text}`);
  }
  return res.json();
}

export async function getTemplates() {
  const res = await fetch(`${BASE_URL}/templates`);
  return res.json();
}

export async function gradeAligned(
  imageDataUrl: string,
  gridData: Record<string, unknown>
) {
  const blob = await (await fetch(imageDataUrl)).blob();
  const file = new File([blob], "aligned.jpg", { type: "image/jpeg" });
  return gradeFile(file, false, true);
}
