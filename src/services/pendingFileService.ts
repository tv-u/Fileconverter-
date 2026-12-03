let pendingFiles: File[] = [];

export function setPendingHandoffFiles(files: File[]): void {
  pendingFiles = files;
}

export function consumePendingHandoffFiles(): File[] {
  const copy = [...pendingFiles];
  pendingFiles = [];
  return copy;
}
