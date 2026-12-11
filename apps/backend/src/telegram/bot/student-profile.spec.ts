import { PersonKind } from '@psychology/types';
import { describePerson, kindOf, missingStep, parseClassName, parseFullName, stepAfter } from './student-profile';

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

describe('who is writing', () => {
  it('treats people who gave a class before kinds existed as students', () => {
    expect(kindOf({ fullName: 'A B', className: '7-B' })).toBe(PersonKind.STUDENT);
    expect(missingStep({ fullName: 'A B', className: '7-B' })).toBeNull();
    expect(missingStep({ fullName: 'A B' })).toBe('KIND');
  });

  it('asks each kind only its own questions', () => {
    expect(missingStep({ kind: PersonKind.TEACHER, fullName: 'Nodira Usmonova' })).toBeNull();
    expect(missingStep({ kind: PersonKind.PARENT, fullName: 'Dilnoza Karimova' })).toBe('CHILD_NAME');
    expect(missingStep({ kind: PersonKind.PARENT, fullName: 'D K', childName: 'A K' })).toBe('CLASS');
    expect(stepAfter(PersonKind.PARENT, 'CHILD_NAME')).toBe('CLASS');
    expect(stepAfter(PersonKind.TEACHER, 'NAME')).toBeNull();
  });

  it('describes each kind the way staff see it', () => {
    expect(describePerson({ fullName: 'Aziza Karimova', className: '7-B' })).toBe('Aziza Karimova, 7-B');
    expect(describePerson({ kind: PersonKind.PARENT, fullName: 'Dilnoza Karimova', childName: 'Aziza Karimova', className: '7-B' }))
      .toBe('Dilnoza Karimova · ota-ona (Aziza Karimova, 7-B)');
    expect(describePerson({ kind: PersonKind.TEACHER, fullName: 'Nodira Usmonova' })).toBe('Nodira Usmonova · o‘qituvchi');
    expect(describePerson({})).toBeNull();
  });
});
