import { parseClassName, parseFullName } from './student-profile';

describe('student profile input', () => {
  it.each([
    ['7b', '7-B'],
    ['7-B', '7-B'],
    ['7 - b', '7-B'],
    ['11 "A"', '11-A'],
    ['5 «v»', '5-V'],
    ['9А', '9-А'],
    ['7', '7'],
    [' 10 ', '10'],
  ])('normalises class %p to %p', (raw, expected) => {
    expect(parseClassName(raw)).toBe(expected);
  });

  it.each(['0', '12', 'abc', '', '7-BB', '7b sinf o‘quvchisi'])('rejects class %p', (raw) => {
    expect(parseClassName(raw)).toBeNull();
  });

  it('tidies a name and keeps the student’s own spelling', () => {
    expect(parseFullName('  aziza   karimova ')).toBe('aziza karimova');
    expect(parseFullName('O‘g‘iloy Rahimova')).toBe('O‘g‘iloy Rahimova');
  });

  it.each(['ab', '12345', '', 'x'.repeat(61)])('rejects name %p', (raw) => {
    expect(parseFullName(raw)).toBeNull();
  });
});
