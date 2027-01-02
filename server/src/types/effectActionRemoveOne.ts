// 相手のスピリット/アルティメット/ブレイヴ/ネクサス/創界神ネクサスのどれか1つ（または複数）を破壊する／戻すアクションの型（effectAction.ts から分けた）
import type { Color, EffectCounter } from "../type"
import type { PickedTargets, Runtime } from "./effectAction"
import type { GrandwalkerDestroyFilter } from "./grandwalkerAction"

// 相手のS/U/B/N/(創界神)対象（braveは合体中も含む、combinedBraveは合体中のみ、grandwalkerはdestroy専用でgrandwalkerFilter必須、sameColorAsEventSubjectは誘発主体と同色、imajinOnlyは異魔神ブレイヴ、allは同時処理、count/countCounter/countMaxは複数同時破壊、maxBpFromSelfはself以下）
export type RemoveOneOfAnyTypeAction =
    { type: "removeOneOfAnyType"; picked?: Runtime<PickedTargets>; mode: "destroy" | "toHand" | "toDeckBottom"; maxBpFromSelf?: true; symbolCount?: number; imajinOnly?: true; sameColorAsEventSubject?: true; colors?: Runtime<Color[]>; all?: true; count?: number; countCounter?: EffectCounter; countMax?: number; chosenIds?: Runtime<string[]> } & (
     | { types?: ("spirit" | "ultimate" | "brave" | "combinedBrave" | "nexus")[]; grandwalkerFilter?: never; braveFamilyExclude?: never }
     | { types: ["brave"]; braveFamilyExclude: string; grandwalkerFilter?: never } // この系統を持たないブレイヴだけ（CB13-064）
     | { mode: "destroy"; types: [...("spirit" | "ultimate" | "brave" | "combinedBrave" | "nexus")[], "grandwalker"] | ["grandwalker", ...("spirit" | "ultimate" | "brave" | "combinedBrave" | "nexus")[]]; grandwalkerFilter: GrandwalkerDestroyFilter; braveFamilyExclude?: never }
    )
