// Управление активными фоновыми задачами и защита от зависаний (/stopjob)

type ActiveTask = {
  id: string;
  name: string;
  startedAt: number;
  controller: AbortController;
};

class TaskManager {
  private tasks = new Map<string, ActiveTask>();

  public register(id: string, name: string): AbortController {
    if (this.tasks.has(id)) {
      this.cancel(id);
    }
    const controller = new AbortController();
    this.tasks.set(id, {
      id,
      name,
      startedAt: Date.now(),
      controller,
    });
    return controller;
  }

  public cancel(id: string): boolean {
    const task = this.tasks.get(id);
    if (task) {
      task.controller.abort();
      this.tasks.delete(id);
      return true;
    }
    return false;
  }

  public cancelAll(): number {
    let count = 0;
    for (const [id, task] of this.tasks.entries()) {
      task.controller.abort();
      this.tasks.delete(id);
      count++;
    }
    return count;
  }

  public list(): { id: string; name: string; durationSec: number }[] {
    const now = Date.now();
    const result: { id: string; name: string; durationSec: number }[] = [];
    for (const task of this.tasks.values()) {
      result.push({
        id: task.id,
        name: task.name,
        durationSec: Math.round((now - task.startedAt) / 1000),
      });
    }
    return result;
  }
}

export const taskManager = new TaskManager();
