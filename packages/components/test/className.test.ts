import { describe, it, expect } from 'vitest'
import {
  classNameFromExp,
  classNameFromExports,
  isUsableClassName,
  protoConstructorName,
} from '../src/common/className'

describe('isUsableClassName', () => {
  it('rejects empty, generic, and minified names', () => {
    expect(isUsableClassName('')).toBe(false)
    expect(isUsableClassName('Object')).toBe(false)
    expect(isUsableClassName('Function')).toBe(false)
    expect(isUsableClassName('Contract')).toBe(false)
    expect(isUsableClassName('t')).toBe(false)
    expect(isUsableClassName('fn')).toBe(false)
  })

  it('accepts real class names', () => {
    expect(isUsableClassName('Counter')).toBe(true)
    expect(isUsableClassName('NFT')).toBe(true)
  })
})

describe('protoConstructorName', () => {
  it('reads a usable prototype constructor name', () => {
    class Counter {}
    expect(protoConstructorName(new Counter())).toBe('Counter')
  })

  it('ignores Object and Contract', () => {
    expect(protoConstructorName({})).toBeUndefined()
    class Contract {}
    expect(protoConstructorName(new Contract())).toBeUndefined()
  })
})

describe('classNameFromExp', () => {
  it('parses new ClassName(...)', () => {
    expect(classNameFromExp('new Counter(1, 2)')).toBe('Counter')
    expect(classNameFromExp('const x = new NFT("a")')).toBe('NFT')
  })

  it('ignores unusable names', () => {
    expect(classNameFromExp('new Object()')).toBeUndefined()
    expect(classNameFromExp('new t()')).toBeUndefined()
    expect(classNameFromExp('Counter()')).toBeUndefined()
  })
})

describe('classNameFromExports', () => {
  it('matches an instance to a named export', () => {
    class Token {}
    class Other {}
    expect(classNameFromExports(new Token(), { Other, Token })).toBe('Token')
  })

  // An object from another load has its own prototype, so only `instanceof` matches, and it
  // matches every class the object's class extends. `Object.create` gives that shape here.
  const fromAnotherLoad = <T extends object>(cls: new () => T): T =>
    Object.create(Object.create(cls.prototype))

  describe('labels a subclass object with its own class', () => {
    class Token {}
    class TokenEx extends Token {}

    it('when the parent is listed first', () => {
      expect(classNameFromExports(fromAnotherLoad(TokenEx), { Token, TokenEx })).toBe('TokenEx')
    })

    it('when the subclass is listed first', () => {
      expect(classNameFromExports(fromAnotherLoad(TokenEx), { TokenEx, Token })).toBe('TokenEx')
    })

    it('and a parent object with the parent', () => {
      expect(classNameFromExports(fromAnotherLoad(Token), { Token, TokenEx })).toBe('Token')
    })

    it('when the prototype is the export itself', () => {
      expect(classNameFromExports(new TokenEx(), { Token, TokenEx })).toBe('TokenEx')
      expect(classNameFromExports(new Token(), { Token, TokenEx })).toBe('Token')
    })
  })

  it('names the deepest class of a three-level chain', () => {
    class A {}
    class B extends A {}
    class C extends B {}
    const exports = { A, B, C }
    expect(classNameFromExports(fromAnotherLoad(C), exports)).toBe('C')
    expect(classNameFromExports(fromAnotherLoad(B), exports)).toBe('B')
    expect(classNameFromExports(fromAnotherLoad(A), exports)).toBe('A')
  })

  it('names the right class among siblings', () => {
    class Base {}
    class Left extends Base {}
    class Right extends Base {}
    const exports = { Base, Left, Right }
    expect(classNameFromExports(fromAnotherLoad(Right), exports)).toBe('Right')
    expect(classNameFromExports(fromAnotherLoad(Left), exports)).toBe('Left')
  })

  it('skips exports that are not classes', () => {
    class Token {}
    class TokenEx extends Token {}
    const exports = { config: { name: 'x' }, VERSION: 1, Token, TokenEx }
    expect(classNameFromExports(fromAnotherLoad(TokenEx), exports)).toBe('TokenEx')
  })

  it('skips an export whose instanceof throws', () => {
    class Token {}
    class TokenEx extends Token {}
    class Broken {
      static [Symbol.hasInstance](): boolean {
        throw new Error('no')
      }
    }
    const exports = { Broken, Token, TokenEx }
    expect(classNameFromExports(fromAnotherLoad(TokenEx), exports)).toBe('TokenEx')
  })

  it('gives the first name of a class exported under two names', () => {
    class Token {}
    class TokenEx extends Token {}
    const exports = { Alias: Token, Token, TokenEx }
    expect(classNameFromExports(fromAnotherLoad(TokenEx), exports)).toBe('TokenEx')
    expect(classNameFromExports(fromAnotherLoad(Token), exports)).toBe('Alias')
  })

  it('returns undefined when no export matches', () => {
    class Token {}
    class Other {}
    expect(classNameFromExports(fromAnotherLoad(Token), { Other })).toBeUndefined()
    expect(classNameFromExports(null, { Token })).toBeUndefined()
  })
})
