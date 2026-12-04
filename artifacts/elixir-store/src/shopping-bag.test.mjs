import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBag, changeBagQuantity, bagTotal } from './shopping-bag.ts';

test('add distinct products, change quantities and remove without Shopify IDs', () => {
  let bag = changeBagQuantity([], 1, 1);
  bag = changeBagQuantity(bag, 2, 1);
  bag = changeBagQuantity(bag, 1, 1);
  assert.deepEqual(bag, [{productId: 1, quantity: 2}, {productId: 2, quantity: 1}]);
  assert.equal(bagTotal(bag, [{id: 1, price: 8.5}, {id: 2, price: 14.75}]), 31.75);
  assert.deepEqual(changeBagQuantity(bag, 2, -1), [{productId: 1, quantity: 2}]);
});

test('saved bags survive reload, reject malformed lines and cap quantities at ten', () => {
  const saved = JSON.stringify([{productId: 1, quantity: 2}, {productId: 2, quantity: 1}]);
  assert.deepEqual(parseBag(JSON.parse(saved)), JSON.parse(saved));
  assert.deepEqual(parseBag([{productId: 1, quantity: 100}, {productId: 2, quantity: -1}, null]), [{productId: 1, quantity: 10}]);
  assert.deepEqual(parseBag({}), []);
});

test('KWD arithmetic uses three-decimal fils precision', () => {
  assert.equal(bagTotal([{productId: 1, quantity: 3}], [{id: 1, price: 0.1}]), 0.3);
});
