/**
 * Minimal typings for the File System Access API entry point.
 * (Directory handle iteration comes from the "dom.asynciterable" lib.)
 */
interface Window {
  showSaveFilePicker?: (options?: { suggestedName?: string }) => Promise<FileSystemFileHandle>;
  showDirectoryPicker?: (options?: {
    mode?: "read" | "readwrite";
    id?: string;
  }) => Promise<FileSystemDirectoryHandle>;
}
