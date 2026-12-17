// 【マイユニット】のアクション（BSC18。logic/keywords/myUnit.ts）

import type { EffectAction, Runtime } from "./effectAction"
import type { TargetFilter } from "../type"

// 【マイユニット：N】のコスト（pay の cost にだけ書く。logic/keywords/myUnit.ts）。filter に合う自分のスピリット（アルティメットは除く・発生源自身は除く）を count 体選び、1体なら発生源の右隣、2体なら1体目を左隣・2体目を右隣に field.spirits を並べ替える。どちらを左右にするかは持ち主が選ぶ。andThen／chosenIds／choosing／eventTargetId は内部用（pay が then を andThen に入れて渡す。並べ終えたら andThen を解いてから myUnitActivated を解く）
export type LineUpAction = { type: "lineUp"; count: 1 | 2; filter?: TargetFilter; chosenIds?: Runtime<string[]>; choosing?: Runtime<true>; andThen?: Runtime<EffectAction>; eventTargetId?: Runtime<string> }

// 内部専用。lineUp が「AすることでB」の B を解き終えた直後に積み、fieldEvent "ownKeywordActivated"（keyword:"myUnit"、並べたスピリットは eventInfo.myUnitPartners）を発火する
export type MyUnitActivatedAction = { type: "myUnitActivated"; partnerIds: string[] }
