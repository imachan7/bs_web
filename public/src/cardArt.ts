// カード画像の URL と、カード要素へ画像を重ねる処理（対戦画面とデッキビルダーで共用）
// 旧カードの画像も出す（2026-12-11 ユーザー決定。それまでは合言葉で出す隠し要素だった #359）。画像が無いカードは <img> の onerror で外し、従来のテキスト表示にフォールバックする
// 本番はバケットから直接配る（Cloud Run を通さない。#638）。ローカル開発と Discord Activity（*.discordsays.com。
// Portal の URL Mapping が相対パスにしか効かない）は、サーバーが配る相対パスのまま
// 呼ぶたびに決める（smoke が node で読み込むので、読み込み時に location を触らない）
function cardImageBase(): string {
    const host = typeof location === "undefined" ? "localhost" : location.hostname
    return host === "localhost" || host === "127.0.0.1" || host.endsWith(".discordsays.com") ? "/imgs/cards" : "https://storage.googleapis.com/bs-web-card-images"
}

export function cardImageUrl(cardId: string, size: "lg" | "md" | "sm" | "xs" = "md"): string {
    return `${cardImageBase()}/${size}/${cardSetDir(cardId)}/${cardId}.webp`
}

// 高精細の画面（devicePixelRatio 2 以上）でだけ lg（幅360px）を読ませる srcset。md（幅144px）を
// 表示の幅いっぱいに出すと Retina では2倍に引き伸ばされて粗く見えるため。普通の画面で読む量は変えない
export function cardImageSrcset(cardId: string): string | null {
    const md = cardImageUrl(cardId, "md")
    const lg = cardImageUrl(cardId, "lg")
    return md && lg ? `${md} 1x, ${lg} 2x` : null
}

// 画像の置き場の弾フォルダ。プロモ（P001・PX01・X014）は番号に「-」が無いので英字の部分で分ける。
// scripts/download-card-images.ts と同じ決め方
export function cardSetDir(cardId: string): string {
    const dash = cardId.indexOf("-")
    return dash >= 0 ? cardId.slice(0, dash) : cardId.replace(/\d+$/, "")
}

// 配置は画像ありの1つにそろえる（2026-12-22 利用者決定）。画像が無い・読み込みに
// 失敗したときも .has-art の配置のまま、絵の場所を「色の地＋カード名」の板
// （.card-art-plate）に差し替えるだけ。画像なし専用の配置は持たない
const artLoaded = new Set<string>()
const artMissing = new Set<string>()

// 対戦で使うデッキの画像を先に読んでおく（画面に出た時点で初めて読むと、出た瞬間に絵が無い・遅れて出る）。
// 読めたものは artLoaded に入るので、attachCardArt が最初から .has-art を付ける
export function preloadCardArt(cardIds: Iterable<string>): void {
    for (const cardId of new Set(cardIds)) {
        const url = cardImageUrl(cardId)
        if (url === null || artLoaded.has(cardId) || artMissing.has(cardId)) continue
        const img = new Image()
        img.onload = () => artLoaded.add(cardId)
        img.onerror = () => artMissing.add(cardId)
        img.src = url
    }
}

export function attachCardArt(el: HTMLElement, cardId: string, name: string, size: "lg" | "md" = "md"): void {
    el.title = name
    el.classList.add("has-art")
    // 絵の場所の板。絵が読めたら絵が上に重なって隠れ、読めなければこの板が見える
    const plate = document.createElement("div")
    plate.className = "card-art-plate"
    plate.textContent = name
    el.appendChild(plate)
    const url = cardImageUrl(cardId, size)
    if (url === null || artMissing.has(cardId)) return
    const art = document.createElement("img")
    art.className = "card-art"
    art.alt = ""
    // デッキ構築の一覧は全カードを一度に描くので、画面に近づいたものだけ読む（ブラウザ標準の遅延読み込み）
    art.loading = "lazy"
    art.src = url
    if (size === "md") art.srcset = cardImageSrcset(cardId) ?? ""
    art.onload = () => {
        artLoaded.add(cardId)
    }
    art.onerror = () => {
        artMissing.add(cardId)
        artLoaded.delete(cardId)
        art.remove()
    }
    el.appendChild(art)
}

// 再描画で DOM を作り直すとき、旧 DOM の <img> を新 DOM の対応位置へ移し替えて使い回す。
// 新規 <img>（loading="lazy"）はキャッシュ済みでもデコード完了まで絵が出ないフレームがあり、
// コアを1個動かすたびに盤面・手札の全カード画像が作り直されると画面がちらつく（#1592）
export type ImagePool = Map<string, HTMLImageElement[]>

export function takeImagePool(root: ParentNode): ImagePool {
    const pool: ImagePool = new Map()
    for (const img of root.querySelectorAll("img")) {
        const key = `${img.className}\n${img.getAttribute("src") ?? ""}`
        const list = pool.get(key)
        if (list) list.push(img)
        else pool.set(key, [img])
    }
    return pool
}

export function applyImagePool(pool: ImagePool, root: ParentNode): void {
    for (const img of [...root.querySelectorAll("img")]) {
        const key = `${img.className}\n${img.getAttribute("src") ?? ""}`
        const reused = pool.get(key)?.shift()
        if (!reused || reused === img) continue
        reused.alt = img.alt
        const style = img.getAttribute("style")
        if (style === null) reused.removeAttribute("style")
        else reused.setAttribute("style", style)
        img.replaceWith(reused)
    }
}

export function preserveImages(prev: ParentNode, next: ParentNode): void {
    applyImagePool(takeImagePool(prev), next)
}

// マウスのある端末で、カードに載せたときの拡大表示（lg）を出す。絵が無いカード・読めないときは何も出さない。
// lg は載せたときにだけ読む（ふだんの画面では読まない。スマホでは出さない）
// touch：スマホの長押し。マウスの無い端末では、長押ししたときだけ読む（タップのたびに大きな絵を読まない）
export function hoverArt(cardId: string, touch = false): HTMLImageElement | null {
    if (!touch && typeof matchMedia === "function" && !matchMedia("(hover: hover) and (pointer: fine)").matches) return null
    const url = cardImageUrl(cardId, "lg")
    if (url === null || artMissing.has(cardId)) return null
    const img = document.createElement("img")
    img.className = "hover-art"
    img.alt = ""
    img.src = url
    img.onerror = () => img.remove()
    return img
}
