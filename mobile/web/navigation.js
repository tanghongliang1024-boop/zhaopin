export function handleBack({ dialog, canGoBack, back, minimize }) {
  if (dialog) dialog.close();
  else if (canGoBack) back();
  else minimize();
}
