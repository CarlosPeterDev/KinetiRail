/** The single command vocabulary shared by keyboard, touch and body control. */
export type Command = 'left' | 'right' | 'jump' | 'slide' | 'board' | 'pause';
export type CommandSource = 'keyboard' | 'touch' | 'body';
export type CommandListener = (command: Command, source: CommandSource) => void;

export interface Controller {
  attach(input: InputManager): void;
  detach(): void;
}

export class InputManager {
  private listeners = new Set<CommandListener>();
  private controllers: Controller[] = [];

  add(controller: Controller): void {
    controller.attach(this);
    this.controllers.push(controller);
  }

  emit(command: Command, source: CommandSource): void {
    for (const l of this.listeners) l(command, source);
  }

  subscribe(listener: CommandListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispose(): void {
    this.controllers.forEach((c) => c.detach());
    this.controllers = [];
    this.listeners.clear();
  }
}
