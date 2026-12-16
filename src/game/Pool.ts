/** Minimal object pool so a run allocates nothing once warmed up. */
export class Pool<T> {
  private free: T[] = [];
  created = 0;

  constructor(private make: () => T) {}

  acquire(): T {
    const item = this.free.pop();
    if (item !== undefined) return item;
    this.created++;
    return this.make();
  }

  release(item: T): void {
    this.free.push(item);
  }
}
