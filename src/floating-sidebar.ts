import type { AddonApi } from '@pulsesync/addon-sdk'
import { settings } from './settings'

export function startFloatingSidebar(api: AddonApi) {
    let enabled = settings.store.floatingSidebar, stopped = false, frame = 0
    let native: HTMLElement | null = null, panel: HTMLElement | null = null
    let profileButton: HTMLButtonElement | null = null, avatarMarkup = ''
    let expanded = false, pinsHost: HTMLDivElement | null = null, expandButton: HTMLButtonElement | null = null, pinsMarkup = '*'
    let collapsedAnchor: { left: number; top: number } | null = null, collapsedHeight = 344
    let sizeAnimation: Animation | undefined
    let restoreMenu: (() => void) | undefined

    function pinKey(item: HTMLElement, index: number) {
        return JSON.stringify([item.querySelector('a[href]')?.getAttribute('href'), item.getAttribute('aria-label'), item.querySelector('[data-test-id="PIN_TITLE"]')?.textContent?.trim(), index])
    }
    function openPinMenu(item: HTMLElement, x: number, y: number) {
        restoreMenu?.()
        const trigger = item.querySelector<HTMLButtonElement>('[data-test-id="PIN_CONTEXT_MENU_BUTTON"] button')
        if (!trigger) return
        let menu: HTMLElement | null = null, previous: string | null = null
        let layer: HTMLElement | null = null
        const placeMenu = () => {
            const current = document.querySelector<HTMLElement>('[data-test-id="PIN_CONTEXT_MENU"]')?.closest<HTMLElement>('[role="menu"]')
            if (!current) return
            if (menu !== current) { menu = current; previous = menu.getAttribute('style') }
            if (!layer) {
                for (let parent = menu.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
                    if (getComputedStyle(parent).position === 'fixed') {
                        layer = parent; layer.setAttribute('data-mwt-pin-menu-layer', ''); break
                    }
                }
            }
            const left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8))
            const top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))
            for (const [name, value] of Object.entries({ position: 'fixed', left: left + 'px', top: top + 'px', transform: 'none' })) menu.style.setProperty(name, value, 'important')
        }
        const observer = new MutationObserver(() => {
            placeMenu()
            if (trigger.getAttribute('aria-expanded') !== 'true' && !document.querySelector('[data-test-id="PIN_CONTEXT_MENU"]')) restoreMenu?.()
        })
        restoreMenu = () => {
            observer.disconnect()
            layer?.removeAttribute('data-mwt-pin-menu-layer')
            if (menu) { if (previous === null) menu.removeAttribute('style'); else menu.setAttribute('style', previous) }
            restoreMenu = undefined
        }
        observer.observe(document.body, { childList: true, subtree: true })
        trigger.click()
        queueMicrotask(placeMenu)
    }

    function renderPins() {
        if (!pinsHost || !native) return
        const pins = [...native.querySelectorAll<HTMLElement>('[data-test-id="PIN_ITEM"]')]
        const stats = native.querySelector<HTMLElement>('#ym-stats-button')
        const statsVisible = !!stats && getComputedStyle(stats.closest('li') ?? stats).display !== 'none'
        const signature = pins.map((item, index) => JSON.stringify([pinKey(item, index), item.querySelector('img')?.outerHTML])).join('|') + JSON.stringify([statsVisible, stats?.querySelector('svg')?.outerHTML])
        if (signature === pinsMarkup) return
        pinsMarkup = signature
        pinsHost.replaceChildren()
        for (const [index, item] of pins.entries()) {
            const label = item.getAttribute('aria-label') ?? item.querySelector('[data-test-id="PIN_TITLE"]')?.textContent?.trim() ?? 'Закреплённое'
            const key = pinKey(item, index)
            const findOriginal = () => [...(native?.querySelectorAll<HTMLElement>('[data-test-id="PIN_ITEM"]') ?? [])].find((pin, i) => pinKey(pin, i) === key)
            const button = document.createElement('button')
            button.type = 'button'; button.dataset.mwtSidebarPin = label
            button.title = label; button.setAttribute('aria-label', label)
            const image = item.querySelector('img')
            if (image) { const cover = image.cloneNode(true) as HTMLImageElement; cover.alt = ''; button.append(cover) }
            else button.textContent = item.querySelector('[data-test-id="PIN_TITLE"]')?.textContent?.slice(0, 1) ?? '♪'
            button.addEventListener('click', () => {
                const original = findOriginal()
                const wave = /моя волна|my wave/i.test(label + (original?.querySelector('[data-test-id="PIN_SUBTITLE"]')?.textContent ?? ''))
                const target = wave ? original?.querySelector<HTMLElement>('[data-test-id="PLAY_BUTTON"], [data-test-id="PAUSE_BUTTON"]') : original?.querySelector<HTMLElement>('a[href]')
                if (!stopped) (target ?? original)?.click()
            })
            button.addEventListener('contextmenu', event => {
                event.preventDefault()
                const original = findOriginal()
                if (!stopped && original) openPinMenu(original, event.clientX, event.clientY)
            })
            pinsHost.append(button)
        }
        if (!pins.length) {
            const empty = document.createElement('span')
            empty.className = 'ps-mwt-sidebar-pins-empty'; empty.textContent = 'Пусто'
            empty.title = 'Нет закреплений'; pinsHost.append(empty)
        }
        if (statsVisible && stats) {
            const button = document.createElement('button')
            button.type = 'button'; button.dataset.mwtSidebarAction = 'statistics'
            button.setAttribute('aria-label', 'Статистика'); button.title = 'Статистика'
            const icon = stats.querySelector('svg')
            if (icon) button.append(icon.cloneNode(true))
            button.addEventListener('click', () => {
                if (!stopped) native?.querySelector<HTMLElement>('#ym-stats-button')?.click()
            })
            pinsHost.append(button)
        }
    }

    function togglePins() {
        if (!panel || !pinsHost || !expandButton) return
        sizeAnimation?.cancel(); sizeAnimation = undefined
        const before = panel.getBoundingClientRect()
        if (!expanded) { collapsedAnchor = { left: before.left, top: before.top }; collapsedHeight = before.height }
        expanded = !expanded; pinsHost.hidden = !expanded
        expandButton.setAttribute('aria-expanded', String(expanded))
        panel.toggleAttribute('data-expanded', expanded)
        const after = panel.getBoundingClientRect()
        if (collapsedAnchor) place(collapsedAnchor.left, expanded ? collapsedAnchor.top + (collapsedHeight - after.height) / 2 : collapsedAnchor.top)
        if (!expanded) collapsedAnchor = null
        const frames: Keyframe[] = panel.style.transform === 'none'
            ? [{ height: before.height + 'px', top: before.top + 'px' }, { height: after.height + 'px', top: panel.style.top }]
            : [{ height: before.height + 'px' }, { height: after.height + 'px' }]
        const animation = panel.animate?.(frames, { duration: 180, easing: 'ease-out' })
        sizeAnimation = animation
        void animation?.finished.then(() => { if (!stopped && sizeAnimation === animation) { sizeAnimation = undefined; restorePosition(); syncAccountAnchor() } }).catch(() => {})
        syncAccountAnchor()
    }
    const positionKey = 'mwt-floating-sidebar-position-v1'
    let position: { x: number; y: number } | null = null
    let drag: { id: number; x: number; y: number; left: number; top: number } | null = null
    try {
        const saved = JSON.parse(localStorage.getItem(positionKey) ?? 'null')
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) position = { x: Math.max(0, Math.min(1, saved.x)), y: Math.max(0, Math.min(1, saved.y)) }
    } catch { /* Use the default position when storage is unavailable. */ }

    function limits(height = panel?.offsetHeight || 344) {
        return { x: Math.max(0, innerWidth - (panel?.offsetWidth || 64) - 16), y: Math.max(0, innerHeight - height - 40) }
    }
    function place(left: number, top: number) {
        if (!panel) return
        const bounds = limits()
        panel.style.left = Math.max(8, Math.min(bounds.x + 8, left)) + 'px'
        panel.style.top = Math.max(32, Math.min(bounds.y + 32, top)) + 'px'
        panel.style.transform = 'none'
        syncAccountAnchor()
    }
    function restorePosition() {
        if (sizeAnimation?.playState === 'running') return
        if (position && !drag) {
            const bounds = limits(expanded ? collapsedHeight : undefined)
            const left = 8 + position.x * bounds.x, top = 32 + position.y * bounds.y
            if (expanded) collapsedAnchor = { left, top }
            place(left, expanded ? top + (collapsedHeight - (panel?.offsetHeight || collapsedHeight)) / 2 : top)
        }
    }
    function savePosition() {
        if (!panel) return
        const bounds = limits(expanded ? collapsedHeight : undefined), rect = panel.getBoundingClientRect()
        const top = Math.max(32, Math.min(bounds.y + 32, expanded ? rect.top + (rect.height - collapsedHeight) / 2 : rect.top))
        if (expanded) collapsedAnchor = { left: rect.left, top }
        position = { x: bounds.x ? (rect.left - 8) / bounds.x : 0, y: bounds.y ? (top - 32) / bounds.y : 0 }
        try { localStorage.setItem(positionKey, JSON.stringify(position)) } catch { /* Dragging still works without persistence. */ }
    }
    function move(event: PointerEvent) {
        if (!drag || drag.id !== event.pointerId) return
        place(drag.left + event.clientX - drag.x, drag.top + event.clientY - drag.y)
    }
    function finish(event: PointerEvent) {
        if (!drag || drag.id !== event.pointerId) return
        const previous = drag
        drag = null; panel?.removeAttribute('data-dragging')
        if (event.type === 'pointercancel') place(previous.left, previous.top)
        else savePosition()
    }
    const buttons = new Map<string, HTMLButtonElement>()
    const items = [
        ['home', 'Моя волна', '[data-test-id="NAVBAR_NAVIGATION_ITEM_HOME"]', 'navigationMyVibe_xs', '/'],
        ['search', 'Поиск', '[data-test-id="NAVBAR_NAVIGATION_ITEM_SEARCH"]', 'navigationSearch_xs', '/search'],
        ['for-you', 'Для вас и Тренды', '[data-test-id="NAVBAR_NAVIGATION_ITEM_FOR_YOU_AND_TRENDS"]', 'navigationForYouAndTrends_xs', '/landing'],
        ['collection', 'Коллекция', '[data-test-id="NAVBAR_NAVIGATION_ITEM_COLLECTION"]', 'navigationCollection_xs', '/collection'],
        ['settings', 'Настройки', 'a[href="/settings"]', 'settingsGear_xs', '/settings'],
    ] as const

    function remove() {
        drag = null
        sizeAnimation?.cancel(); sizeAnimation = undefined
        restoreMenu?.(); collapsedAnchor = null
        panel?.remove(); panel = null; profileButton = null; avatarMarkup = ''; buttons.clear()
        pinsHost = null; expandButton = null; pinsMarkup = '*'; expanded = false
        document.documentElement.removeAttribute('data-mwt-floating-sidebar')
        document.documentElement.style.removeProperty('--ps-sidebar-account-top')
        document.documentElement.style.removeProperty('--ps-sidebar-account-left')
    }

    function syncAccountAnchor() {
        const rect = profileButton?.getBoundingClientRect()
        if (!rect) return
        document.documentElement.style.setProperty('--ps-sidebar-account-top', rect.top + 4 + 'px')
        document.documentElement.style.setProperty('--ps-sidebar-account-left', rect.left + 4 + 'px')
    }

    function refresh() {
        frame = 0
        if (stopped || !enabled) { remove(); return }
        const next = document.querySelector<HTMLElement>('[class*="NavbarDesktop_root"]')
        if (next !== native) {
            nativeObserver.disconnect(); native = next
            if (native) nativeObserver.observe(native, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'aria-expanded', 'href', 'src', 'srcset', 'style'] })
        }
        if (!native || getComputedStyle(native).display === 'none') { remove(); return }
        if (!panel?.isConnected) {
            panel = document.createElement('nav')
            panel.className = 'ps-mwt-sidebar'
            panel.setAttribute('aria-label', 'Быстрая навигация')
            panel.addEventListener('scroll', syncAccountAnchor, { passive: true })
            const handle = document.createElement('button')
            handle.type = 'button'; handle.className = 'ps-mwt-sidebar-drag'
            handle.setAttribute('aria-label', 'Переместить боковую панель')
            const grip = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
            grip.setAttribute('aria-hidden', 'true')
            const dots = document.createElementNS('http://www.w3.org/2000/svg', 'use')
            dots.setAttribute('href', '/icons/sprite.svg#dragDots_xxs'); grip.append(dots); handle.append(grip)
            handle.addEventListener('pointerdown', event => {
                if (event.button !== 0 || !panel) return
                event.preventDefault()
                const rect = panel.getBoundingClientRect()
                drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top }
                panel.setAttribute('data-dragging', '')
                try { handle.setPointerCapture(event.pointerId) } catch { /* Window listeners also cover uncaptured pointers. */ }
            })
            handle.addEventListener('keydown', event => {
                if (!panel || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
                event.preventDefault()
                const rect = panel.getBoundingClientRect(), step = event.shiftKey ? 20 : 5
                place(rect.left + (event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0), rect.top + (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0))
                savePosition()
            })
            panel.append(handle)
            expandButton = document.createElement('button')
            expandButton.type = 'button'; expandButton.className = 'ps-mwt-sidebar-expand'
            expandButton.setAttribute('aria-label', 'Закреплённые волны'); expandButton.setAttribute('aria-expanded', 'false')
            const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
            arrow.setAttribute('aria-hidden', 'true')
            const arrowUse = document.createElementNS('http://www.w3.org/2000/svg', 'use')
            arrowUse.setAttribute('href', '/icons/sprite.svg#arrowRight_xxs'); arrow.append(arrowUse); expandButton.append(arrow)
            expandButton.addEventListener('click', togglePins); panel.append(expandButton)
            for (const [action, label, selector] of items) {
                const button = document.createElement('button')
                button.type = 'button'; button.dataset.mwtSidebarAction = action
                button.setAttribute('aria-label', label); button.title = label
                // React derives onMouseEnter from the bubbling mouseover event.
                // Next's native links use it to prefetch before their click handler.
                const navigationIntent = () => {
                    native?.querySelector<HTMLElement>(selector)?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
                }
                button.addEventListener('mouseenter', navigationIntent)
                button.addEventListener('focus', navigationIntent)
                button.addEventListener('touchstart', navigationIntent, { passive: true })
                button.addEventListener('mouseleave', () => {
                    native?.querySelector<HTMLElement>(selector)?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))
                })
                button.addEventListener('click', () => {
                    if (stopped) return
                    native?.querySelector<HTMLElement>(selector)?.click()
                })
                buttons.set(action, button); panel.append(button)
            }
            pinsHost = document.createElement('div'); pinsHost.className = 'ps-mwt-sidebar-pins'; pinsHost.hidden = true
            pinsHost.setAttribute('aria-label', 'Закреплённые волны')
            panel.insertBefore(pinsHost, buttons.get('settings') ?? null)
            // Render the avatar in our own layer; invoke the native account button
            // in place so its React ownership and popup anchor are preserved.
            profileButton = document.createElement('button')
            profileButton.type = 'button'; profileButton.className = 'ps-mwt-sidebar-profile'
            profileButton.dataset.mwtSidebarAction = 'profile'
            profileButton.setAttribute('aria-label', 'Ваш профиль'); profileButton.title = 'Ваш профиль'
            profileButton.setAttribute('aria-haspopup', 'true')
            profileButton.addEventListener('click', () => {
                if (!stopped) native?.querySelector<HTMLButtonElement>('.UserID-Account')?.click()
            })
            panel.append(profileButton); document.body.append(panel)
        }
        const path = location.pathname
        const routeAction = items.find(([, , , , route]) => path === route || (route !== '/' && path.startsWith(route + '/')))?.[0]
        for (const [action, , selector, fallback] of items) {
            const button = buttons.get(action)!
            const target: HTMLElement | null = native.querySelector<HTMLElement>(selector)
            let visible = !!target
            for (let element: HTMLElement | null = target; element && element !== native; element = element.parentElement) {
                if (getComputedStyle(element).display === 'none') visible = false
            }
            button.hidden = !visible
            const icon = target?.querySelector('svg')
            const href = icon?.querySelector('use')?.getAttribute('href') ?? icon?.querySelector('use')?.getAttribute('xlink:href') ?? '/icons/sprite.svg#' + fallback
            if (button.dataset.icon !== href) {
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
                svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false')
                const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
                use.setAttribute('href', href); svg.append(use); button.replaceChildren(svg)
                button.dataset.icon = href
            }
            const active = routeAction ? action === routeAction : target?.getAttribute('aria-current') === 'page' || target?.closest('[aria-current="page"]') != null
            const current = active ? 'page' : 'false'
            if (button.getAttribute('aria-current') !== current) button.setAttribute('aria-current', current)
            button.disabled = !target
        }
        const profile = native.querySelector<HTMLButtonElement>('.UserID-Account')
        const avatar = profile?.querySelector('.UserID-Avatar, img, svg')
        if (profileButton) {
            profileButton.disabled = !profile
            profileButton.setAttribute('aria-expanded', profile?.getAttribute('aria-expanded') ?? 'false')
            const markup = avatar?.outerHTML ?? 'fallback'
            if (avatarMarkup !== markup) {
                avatarMarkup = markup
                if (avatar) profileButton.replaceChildren(avatar.cloneNode(true))
                else {
                    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
                    svg.setAttribute('aria-hidden', 'true')
                    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
                    use.setAttribute('href', '/icons/sprite.svg#twoUsers_xxs'); svg.append(use)
                    profileButton.replaceChildren(svg)
                }
            }
        }
        document.documentElement.setAttribute('data-mwt-floating-sidebar', '')
        renderPins()
        restorePosition()
        syncAccountAnchor()
    }

    function schedule() { if (enabled && !stopped && !frame) frame = requestAnimationFrame(refresh) }
    const nativeObserver = new MutationObserver(schedule)
    const rootObserver = new MutationObserver(() => {
        if (!native?.isConnected || !panel?.isConnected) schedule()
    })
    function apply() {
        if (enabled) {
            if (document.body) rootObserver.observe(document.body, { childList: true, subtree: true })
            refresh()
        } else { rootObserver.disconnect(); nativeObserver.disconnect(); native = null; remove() }
    }
    const unsubscribe = api.settings.onChange(values => {
        if (Object.hasOwn(values, 'floatingSidebar')) { enabled = settings.store.floatingSidebar; apply() }
    })
    window.addEventListener('resize', schedule)
    window.addEventListener('popstate', schedule)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    if (document.body) apply()
    else document.addEventListener('DOMContentLoaded', apply, { once: true })
    return () => {
        stopped = true; unsubscribe(); cancelAnimationFrame(frame)
        rootObserver.disconnect(); nativeObserver.disconnect(); remove()
        document.removeEventListener('DOMContentLoaded', apply)
        window.removeEventListener('resize', schedule); window.removeEventListener('popstate', schedule)
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', finish)
    }
}
