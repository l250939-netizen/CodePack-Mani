"use client";

import { useRef } from "react";

interface Options {
  onHandle: (handle: FileSystemDirectoryHandle) => void;
  onFiles: (files: FileList) => void;
}

/**
 * Folder/file selection. Chromium gets the real directory picker (File System Access API);
 * other browsers use <input webkitdirectory>. Render `inputs` once somewhere in the tree.
 */
export function useFolderPicker({ onHandle, onFiles }: Options) {
  const folderInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function openFolder() {
    if (typeof window.showDirectoryPicker === "function") {
      try {
        onHandle(await window.showDirectoryPicker({ mode: "read" }));
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // user cancelled
        // Picker blocked (e.g. inside an iframe): fall through to the input fallback.
      }
    }
    folderInput.current?.click();
  }

  const openFiles = () => fileInput.current?.click();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) onFiles(e.target.files);
    e.target.value = ""; // allow picking the same thing again
  };

  const inputs = (
    <>
      <input
        ref={folderInput}
        type="file"
        multiple
        className="hidden"
        tabIndex={-1}
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        onChange={handleChange}
      />
      <input ref={fileInput} type="file" multiple className="hidden" tabIndex={-1} onChange={handleChange} />
    </>
  );

  return { openFolder, openFiles, inputs };
}
