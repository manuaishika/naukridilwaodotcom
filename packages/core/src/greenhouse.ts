import type { FormQuestion } from "./answer";

/**
 * Greenhouse publishes each job's application questions. Reading them from the job link
 * lets answers be prepared before the form is ever opened.
 */
export interface GreenhouseRef { board: string; jobId: string }

export function parseGreenhouseUrl(url: string): GreenhouseRef | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (!/(^|\.)greenhouse\.io$/.test(u.hostname)) return null;
  const path = u.pathname.match(/^\/([\w-]+)\/jobs\/(\d+)/);
  if (path) return { board: path[1]!, jobId: path[2]! };
  const board = u.searchParams.get("for");
  const token = u.searchParams.get("token");
  return board && token && /^[\w-]+$/.test(board) && /^\d+$/.test(token) ? { board, jobId: token } : null;
}

export const greenhouseApiUrl = ({ board, jobId }: GreenhouseRef) =>
  `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${jobId}?questions=true`;

interface RawField { name: string; type: string; values?: Array<{ label: string }> }
interface RawJob { title?: string; company_name?: string; content?: string; questions?: Array<{ label: string; required: boolean; fields: RawField[] }> }

const KIND: Record<string, string> = {
  input_text: "text", textarea: "textarea", input_file: "file",
  multi_value_single_select: "select", multi_value_multi_select: "checkbox",
};

/** `key` is the field's DOM id, so prepared answers land on exactly the right field. */
export function greenhouseQuestions(job: RawJob): FormQuestion[] {
  return (job.questions ?? []).flatMap((q) => {
    const f = q.fields[0];
    if (!f || f.type === "input_hidden") return [];
    return [{
      key: f.name.replace(/\[\]$/, ""),
      label: q.label.trim(),
      inputType: KIND[f.type] ?? "text",
      options: f.values?.length ? f.values.map((v) => v.label) : undefined,
      nameHint: f.name,
      required: q.required,
    }];
  });
}
