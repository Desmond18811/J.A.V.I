import { Types } from 'mongoose';

/**
 * A small in-memory stand-in for a Mongoose model, used by the dev store when Atlas can't be reached.
 * Supports the queries this codebase makes: equality (ObjectIds compared as strings), $in/$nin/$ne,
 * $gt/$gte/$lt/$lte, $regex, $exists, $or/$and, dotted paths, sort/skip/limit/lean/select/populate,
 * and documents with id, save(), set(), get(), toObject(). Unique keys raise Mongo's duplicate error (11000).
 */

const str = (v: any) => (v instanceof Types.ObjectId || (v && typeof v === 'object' && v._bsontype) ? String(v) : v);
const getPath = (o: any, p: string) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const same = (a: any, b: any) => {
  if (a instanceof Date || b instanceof Date) return +new Date(a) === +new Date(b);
  if (a && typeof a === 'object' && a._id && !(a instanceof Types.ObjectId)) a = a._id; // populated ref
  return String(str(a)) === String(str(b));
};

function test(value: any, cond: any): boolean {
  const arr = Array.isArray(value) ? value : [value];
  if (cond instanceof RegExp) return arr.some((v) => typeof v === 'string' && cond.test(v));
  if (cond && typeof cond === 'object' && !(cond instanceof Types.ObjectId) && !(cond instanceof Date) && Object.keys(cond).some((k) => k.startsWith('$'))) {
    return Object.entries(cond).every(([op, arg]: [string, any]) => {
      switch (op) {
        case '$in': return arr.some((v) => arg.some((x: any) => (x instanceof RegExp ? typeof v === 'string' && x.test(v) : same(v, x))));
        case '$nin': return !arr.some((v) => arg.some((x: any) => same(v, x)));
        case '$ne': return !arr.some((v) => same(v, arg));
        case '$eq': return arr.some((v) => same(v, arg));
        case '$gt': return value != null && value > arg;
        case '$gte': return value != null && value >= arg;
        case '$lt': return value != null && value < arg;
        case '$lte': return value != null && value <= arg;
        case '$exists': return (value !== undefined) === !!arg;
        case '$regex': return arr.some((v) => typeof v === 'string' && new RegExp(arg, cond.$options ?? '').test(v));
        case '$options': return true;
        default: return true;
      }
    });
  }
  return arr.some((v) => same(v, cond));
}

export function matches(doc: any, q: any = {}): boolean {
  return Object.entries(q ?? {}).every(([k, cond]) => {
    if (k === '$or') return (cond as any[]).some((c) => matches(doc, c));
    if (k === '$and') return (cond as any[]).every((c) => matches(doc, c));
    return test(getPath(doc, k), cond);
  });
}

function sorter(spec: any) {
  const entries: [string, number][] = typeof spec === 'string' ? spec.split(/\s+/).filter(Boolean).map((f) => (f.startsWith('-') ? [f.slice(1), -1] : [f, 1])) : Object.entries(spec ?? {});
  return (a: any, b: any) => {
    for (const [f, dir] of entries) {
      const x = getPath(a, f), y = getPath(b, f);
      if (x == null && y == null) continue;
      if (x == null) return 1;
      if (y == null) return -1;
      const c = +new Date(x) && +new Date(y) && (x instanceof Date || y instanceof Date) ? +new Date(x) - +new Date(y) : x < y ? -1 : x > y ? 1 : 0;
      if (c) return c * dir;
    }
    return 0;
  };
}

export interface MemoryModelOptions {
  /** Sets of fields that must be unique together. */
  unique?: string[][];
  /** Refs that populate() fills in: field -> rows of the other store. */
  refs?: Record<string, () => any[]>;
}

/** Turn a plain row into a document (in place) so callers can save(), set() and read id. */
export function asDoc(r: any): any {
  if (!r || r.__doc) return r;
  const hidden = (k: string, value: any) => Object.defineProperty(r, k, { value, enumerable: false, writable: true, configurable: true });
  r._id ??= new Types.ObjectId();
  hidden('__doc', true);
  if (!Object.getOwnPropertyDescriptor(r, 'id')) Object.defineProperty(r, 'id', { get() { return String(this._id); }, enumerable: false, configurable: true });
  hidden('save', function (this: any) { this.updatedAt = new Date(); return Promise.resolve(this); });
  hidden('set', function (this: any, k: any, v?: any) { if (typeof k === 'object') Object.assign(this, k); else this[k] = v; return this; });
  hidden('get', function (this: any, k: string) { return getPath(this, k); });
  hidden('markModified', () => undefined);
  hidden('toObject', function (this: any) { return { ...this }; });
  hidden('toJSON', function (this: any) { return { ...this }; });
  return r;
}

export function installMemoryModel(Model: any, rows: any[], opts: MemoryModelOptions = {}): void {
  // Rows restored from .data/memory.json are swapped in as plain objects; make them documents on use.
  const all = () => (rows.forEach(asDoc), rows);
  all();

  const populated = (doc: any, fields: string[]) => {
    if (!fields.length) return doc;
    const out = Object.create(Object.getPrototypeOf(doc), Object.getOwnPropertyDescriptors(doc));
    for (const f of fields) {
      const src = opts.refs?.[f]?.();
      if (!src) continue;
      const hit = src.find((x) => same(x._id, doc[f]));
      if (hit) out[f] = hit;
    }
    return out;
  };

  const chain = (getRows: () => any[], single = false) => {
    let sortSpec: any = null, skipN = 0, limitN = 0;
    const pop: string[] = [];
    const run = () => {
      let r = getRows();
      if (sortSpec) r = [...r].sort(sorter(sortSpec));
      if (skipN) r = r.slice(skipN);
      if (limitN) r = r.slice(0, limitN);
      r = r.map((d) => populated(d, pop));
      return single ? (r[0] ?? null) : r;
    };
    const c: any = {
      sort: (s: any) => ((sortSpec = s), c),
      skip: (n: number) => ((skipN = n), c),
      limit: (n: number) => ((limitN = n), c),
      select: () => c,
      populate: (f: any) => (pop.push(typeof f === 'string' ? f : f?.path), c),
      lean: () => Promise.resolve(run()),
      exec: () => Promise.resolve(run()),
      then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
      catch: (rej: any) => Promise.resolve(run()).catch(rej),
    };
    return c;
  };

  const dup = (doc: any) =>
    (opts.unique ?? []).some((keys) => keys.every((k) => getPath(doc, k) != null) && all().some((r) => r !== doc && keys.every((k) => same(getPath(r, k), getPath(doc, k)))));

  Model.find = (q?: any) => chain(() => all().filter((r) => matches(r, q)));
  Model.findOne = (q?: any) => chain(() => all().filter((r) => matches(r, q)), true);
  Model.findById = (id: any) => chain(() => all().filter((r) => same(r._id, id)), true);
  Model.exists = (q?: any) => Promise.resolve(all().find((r) => matches(r, q)) ? { _id: all().find((r) => matches(r, q))._id } : null);
  Model.countDocuments = (q?: any) => Promise.resolve(all().filter((r) => matches(r, q)).length);
  Model.create = (input: any) => {
    const list = Array.isArray(input) ? input : [input];
    const made = list.map((d) => {
      const doc = asDoc({ _id: new Types.ObjectId(), createdAt: new Date(), updatedAt: new Date(), ...d });
      if (dup(doc)) {
        const err: any = new Error('E11000 duplicate key error (memory store)');
        err.code = 11000;
        throw err;
      }
      rows.push(doc);
      return doc;
    });
    return Promise.resolve(Array.isArray(input) ? made : made[0]);
  };
  const apply = (doc: any, update: any) => {
    const set = update?.$set ?? (Object.keys(update ?? {}).some((k) => k.startsWith('$')) ? {} : update);
    Object.assign(doc, set ?? {});
    if (update?.$push) for (const [k, v] of Object.entries(update.$push)) (doc[k] ??= []).push(v);
    if (update?.$inc) for (const [k, v] of Object.entries(update.$inc)) doc[k] = (doc[k] ?? 0) + (v as number);
    doc.updatedAt = new Date();
    return doc;
  };
  Model.updateOne = (q: any, update: any) => {
    const doc = all().find((r) => matches(r, q));
    if (doc) apply(doc, update);
    return Promise.resolve({ matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 });
  };
  Model.updateMany = (q: any, update: any) => {
    const hit = all().filter((r) => matches(r, q));
    hit.forEach((d) => apply(d, update));
    return Promise.resolve({ matchedCount: hit.length, modifiedCount: hit.length });
  };
  Model.findOneAndUpdate = (q: any, update: any, o: any = {}) => {
    let doc = all().find((r) => matches(r, q));
    if (!doc && o.upsert) {
      doc = asDoc({ _id: new Types.ObjectId(), createdAt: new Date(), ...Object.fromEntries(Object.entries(q ?? {}).filter(([k]) => !k.startsWith('$'))) });
      rows.push(doc);
    }
    if (doc) apply(doc, update);
    return chain(() => (doc ? [doc] : []), true);
  };
  Model.findByIdAndUpdate = (id: any, update: any) => Model.findOneAndUpdate({ _id: id }, update);
  Model.deleteMany = (q?: any) => {
    const keep = all().filter((r) => !matches(r, q));
    const n = rows.length - keep.length;
    rows.splice(0, rows.length, ...keep);
    return Promise.resolve({ deletedCount: n });
  };
  Model.deleteOne = (q?: any) => {
    const i = all().findIndex((r) => matches(r, q));
    if (i >= 0) rows.splice(i, 1);
    return Promise.resolve({ deletedCount: i >= 0 ? 1 : 0 });
  };
}
