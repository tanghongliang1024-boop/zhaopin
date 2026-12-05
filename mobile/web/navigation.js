export function consumeDialogBack(dialog, event) {
  if (!dialog) return;
  event.preventDefault();
  if (typeof dialog.requestClose === 'function') dialog.requestClose();
  else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
}
