// A post's images in posting order: reorder, remove, add more, download.
import { ArrowLeft, ArrowRight, Download, ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { MAX_POST_IMAGES } from "../../../../shared/copytheirstyle/model";
import { imageUrl, uploadImage } from "../lib";

export function PostImages({
  images,
  onChange,
  onBusy,
  fail,
}: {
  images: string[];
  onChange: (images: string[]) => void;
  onBusy: (busy: boolean) => void;
  fail: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const move = (i: number, by: number) => {
    const next = [...images];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  async function add(files: FileList | null) {
    if (!files?.length) return;
    if (images.length + files.length > MAX_POST_IMAGES) return fail(`A post holds at most ${MAX_POST_IMAGES} images.`);
    setUploading(true);
    onBusy(true);
    const added: string[] = [];
    try {
      for (const file of files) {
        if (file.size > 5 * 1024 * 1024) throw new Error(`"${file.name}" is larger than 5 MB.`);
        added.push(await uploadImage(file));
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      if (added.length) onChange([...images, ...added]);
      setUploading(false);
      onBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <>
      <div className="cts-row-inline between">
        <h2>Images</h2>
        <span className="cts-muted">
          {images.length}/{MAX_POST_IMAGES}
        </span>
      </div>
      <p className="cts-muted cts-small">Posted in this order. Saved with the post; download them to post by hand.</p>
      {images.length > 0 && (
        <ol className="cts-post-images">
          {images.map((id, i) => (
            <li key={id}>
              <a href={imageUrl(id)} target="_blank" rel="noreferrer">
                <img src={imageUrl(id)} alt={`Image ${i + 1}`} loading="lazy" />
              </a>
              <span className="cts-post-image-tools">
                <button type="button" className="cts-icon-btn" aria-label={`Move image ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowLeft size={13} />
                </button>
                <button type="button" className="cts-icon-btn" aria-label={`Move image ${i + 1} later`} disabled={i === images.length - 1} onClick={() => move(i, 1)}>
                  <ArrowRight size={13} />
                </button>
                <a className="cts-icon-btn" href={imageUrl(id)} download={`post-image-${i + 1}`} aria-label={`Download image ${i + 1}`}>
                  <Download size={13} />
                </a>
                <button type="button" className="cts-icon-btn" aria-label={`Remove image ${i + 1}`} onClick={() => onChange(images.filter((x) => x !== id))}>
                  <X size={13} />
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => add(e.target.files)} />
      <button type="button" className="cts-btn secondary" disabled={uploading || images.length >= MAX_POST_IMAGES} onClick={() => input.current?.click()}>
        <ImagePlus size={15} /> {uploading ? "Uploading…" : "Add images"}
      </button>
    </>
  );
}
