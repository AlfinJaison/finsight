import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fromMinorUnits, maskAccountNumber, toMinorUnits } from '../src/lib/money.js';

describe('toMinorUnits', () => {
  it('converts whole and fractional amounts without float errors', () => {
    assert.equal(toMinorUnits('100'), 10_000);
    assert.equal(toMinorUnits('125.5'), 12_550);
    assert.equal(toMinorUnits('0.10'), 10);
    assert.equal(toMinorUnits(42.75), 4_275);
    assert.equal(toMinorUnits(' 19.99 '), 1_999);
  });

  it('rejects negatives, too many decimals and garbage', () => {
    for (const bad of ['-5', '1.234', 'abc', '', '1e5', '1,000', 'NaN']) {
      assert.throws(() => toMinorUnits(bad), RangeError, `expected "${bad}" to be rejected`);
    }
  });
});

describe('fromMinorUnits', () => {
  it('formats with exactly two decimals', () => {
    assert.equal(fromMinorUnits(12_550), '125.50');
    assert.equal(fromMinorUnits(5), '0.05');
    assert.equal(fromMinorUnits(0), '0.00');
    assert.equal(fromMinorUnits(-1_234), '-12.34');
  });

  it('accepts BIGINT strings returned by node-postgres', () => {
    assert.equal(fromMinorUnits('9007199254740993'), '90071992547409.93');
  });
});

describe('maskAccountNumber', () => {
  it('keeps only the last four digits', () => {
    assert.equal(maskAccountNumber('AE070331234567890123456'), '****3456');
    assert.equal(maskAccountNumber(''), '');
  });
});
