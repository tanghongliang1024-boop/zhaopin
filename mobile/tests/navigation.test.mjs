import assert from 'node:assert/strict';
import test from 'node:test';
import { consumeDialogBack } from '../web/navigation.js';

test('Back closes the current dialog before leaving the page', () => {
  const event = new Event('gaojiu:back', {cancelable: true});
  let closed = false;
  consumeDialogBack({requestClose() {closed = true;}}, event);
  assert.ok(event.defaultPrevented);
  assert.ok(closed);
});
test('Back leaves native navigation in control when the page has no dialog', () => {
  const event = new Event('gaojiu:back', {cancelable: true});
  consumeDialogBack(null, event);
  assert.equal(event.defaultPrevented, false);
});
test('a dialog may cancel dismissal on older WebViews', () => {
  const dialog = new EventTarget();
  dialog.addEventListener('cancel', e => e.preventDefault());
  dialog.close = () => assert.fail('The dialog vetoed dismissal');
  const event = new Event('gaojiu:back', {cancelable: true});
  consumeDialogBack(dialog, event);
  assert.ok(event.defaultPrevented);
});
