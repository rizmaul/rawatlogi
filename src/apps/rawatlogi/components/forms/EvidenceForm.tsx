import { Field } from "../ui";
import type { RecordFormContext } from "./types";
export function EvidenceForm({ form }: { form: RecordFormContext }) {
  const { data, set, readOnly, state, sources, product, copy, editing } = form;
  return (
    <>
      <Field label="Linked product">
        <select
          disabled={editing}
          required
          value={data.productId}
          onChange={(e) => set("productId", e.target.value)}
        >
          <option value="">Choose product</option>
          {state.products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.data.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Publication title">
        <input
          required
          value={data.title}
          onChange={(e) => set("title", e.target.value)}
        />
      </Field>
      <Field label="Source URL">
        <input
          type="url"
          required
          value={data.url}
          onChange={(e) => set("url", e.target.value)}
        />
      </Field>
      <div className="form-grid">
        <Field label="Year">
          <input
            value={data.year}
            onChange={(e) => set("year", e.target.value)}
          />
        </Field>
        <Field label="Study type">
          <input
            value={data.studyType}
            onChange={(e) => set("studyType", e.target.value)}
            placeholder="e.g. randomized trial, review"
          />
        </Field>
      </div>
      <Field label="Authors">
        <input
          value={data.authors}
          onChange={(e) => set("authors", e.target.value)}
        />
      </Field>
      <Field label="Abstract / source notes">
        <textarea
          rows={6}
          value={data.abstract}
          onChange={(e) => set("abstract", e.target.value)}
        />
      </Field>
      <Field label="What have you actually read?">
        <select
          value={data.access}
          onChange={(e) => set("access", e.target.value)}
        >
          <option value="abstract">Abstract only</option>
          <option value="full-text">Full text reviewed</option>
        </select>
      </Field>
      <Field
        label="Specific claim supported by this source"
        hint="Record population, formulation, duration, and outcome where relevant. Distinguish ingredient from finished-product evidence."
      >
        <textarea
          rows={4}
          value={data.claim}
          onChange={(e) => set("claim", e.target.value)}
        />
      </Field>
      <Field label="Limitations, uncertainty & applicability">
        <textarea
          rows={4}
          value={data.limitations}
          onChange={(e) => set("limitations", e.target.value)}
          placeholder="What does this study not establish about this product?"
        />
      </Field>
      <Field label="Your assessment">
        <select
          value={data.verdict}
          onChange={(e) => set("verdict", e.target.value)}
        >
          {["unreviewed", "supported", "uncertain", "unsupported"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <p className="fine-print">
        Saved evidence can be cited in drafts right away. Editing linked evidence returns approved, unpublished posts to
        draft for another review.
      </p>
    </>
  );
}
