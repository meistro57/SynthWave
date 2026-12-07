import "@testing-library/jest-dom";

/**
 * jsdom 26 ships no `Blob.prototype.text` and no `FileReader.prototype.readAsText`,
 * so anything that reads an uploaded file works in a real browser but throws in
 * tests. These shims restore the browser API surface for jsdom only.
 */
function installFileReadingShims() {
  const blobProto = typeof Blob !== "undefined" ? Blob.prototype : null;
  if (blobProto && typeof blobProto.text !== "function") {
    blobProto.text = function blobText(this: Blob): Promise<string> {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(this);
      });
    };
  }

  const readerProto =
    typeof FileReader !== "undefined" ? (FileReader.prototype as { readAsText?: unknown }) : null;
  if (readerProto && typeof readerProto.readAsText !== "function") {
    readerProto.readAsText = function readAsText(this: FileReader, blob: Blob) {
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      const reader: FileReader = this;
      const internal = blob as Blob & {
        _buffer?: { value?: { toString?: (encoding?: string) => string } };
      };
      const buffer = internal._buffer?.value;
      const text = buffer?.toString?.("utf8") ?? "";

      setTimeout(() => {
        (reader as unknown as { result: string }).result = text;
        const sink = reader as unknown as {
          onload?: ((event: ProgressEvent<FileReader>) => void) | null;
        };
        const handler = sink.onload;
        if (typeof handler === "function") {
          handler.call(reader, new ProgressEvent("load") as ProgressEvent<FileReader>);
        }
      }, 0);
    };
  }
}

installFileReadingShims();
