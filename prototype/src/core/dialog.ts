// 对话树核心：条件分支 / 多选项 / 事件指令（纯逻辑，可单测）

export interface DialogBranch {
  flag: string;
  /** true 时要求 flag 为假 */
  negate?: boolean;
  goto: string;
}

export type DialogAction =
  | { type: 'setFlag'; flag: string; value?: boolean }
  | { type: 'giveItem'; item: string; qty?: number }
  | { type: 'giveEquip'; equip: string; qty?: number }
  | { type: 'takeGold'; amount: number }
  | { type: 'giveGold'; amount: number }
  | { type: 'joinParty'; charId: string }
  | { type: 'healParty' }
  | { type: 'markOpened' }
  | { type: 'startBattle'; enemies: string[]; canFlee?: boolean; winFlag?: string; afterWinDialog?: string; markOpenedOnWin?: boolean }
  | { type: 'openShop'; shopId: string }
  | { type: 'openSave' }
  | { type: 'warp'; mapId: string; x: number; y: number }
  | { type: 'ending' };

export interface DialogChoice {
  label: string;
  next?: string;
  /** 可选条件：flag 为真时才显示；negate=true 时为假才显示 */
  flag?: string;
  negate?: boolean;
  actions?: DialogAction[];
}

export interface DialogNode {
  speaker?: string;
  portrait?: string;
  text: string;
  branch?: DialogBranch[];
  choices?: DialogChoice[];
  actions?: DialogAction[];
  next?: string;
}

export type DialogTree = Record<string, DialogNode>;

/** 循 branch 条件跳转到第一个命中的节点（最多 16 跳防环） */
export function resolveDialogNode(
  tree: DialogTree,
  nodeId: string,
  flags: Record<string, boolean>,
): { id: string; node: DialogNode } | null {
  let cur = nodeId;
  for (let i = 0; i < 16; i++) {
    const node = tree[cur];
    if (!node) return null;
    const hit = node.branch?.find((b) => (b.negate ? !flags[b.flag] : !!flags[b.flag]));
    if (hit) {
      cur = hit.goto;
      continue;
    }
    // 纯路由节点（空文本 + 无选项 + 有 next）自动穿透到默认节点
    if (!node.text && (!node.choices || node.choices.length === 0) && node.next) {
      cur = node.next;
      continue;
    }
    return { id: cur, node };
  }
  return tree[cur] ? { id: cur, node: tree[cur] } : null;
}

/** 过滤当前 flag 下可见的对话选项 */
export function visibleChoices(node: DialogNode, flags: Record<string, boolean>): DialogChoice[] {
  if (!node.choices) return [];
  return node.choices.filter((c) => {
    if (!c.flag) return true;
    return c.negate ? !flags[c.flag] : !!flags[c.flag];
  });
}
