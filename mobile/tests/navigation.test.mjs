import assert from 'node:assert/strict';
import test from 'node:test';
import { handleBack } from '../web/navigation.js';

function press({ dialog, canGoBack }) {
  const calls = [];
  handleBack({
    dialog: dialog && { close: () => calls.push('close') },
    canGoBack,
    back: () => calls.push('back'),
    minimize: () => calls.push('minimize'),
  });
  return calls;
}

test('Back closes the current dialog before leaving the page', () => {
  assert.deepEqual(press({ dialog: true, canGoBack: true }), ['close']);
});
test('Back returns to the previous V4 route', () => {
  assert.deepEqual(press({ dialog: false, canGoBack: true }), ['back']);
});
test('Back at the first page returns to the device launcher', () => {
  assert.deepEqual(press({ dialog: false, canGoBack: false }), ['minimize']);
});
