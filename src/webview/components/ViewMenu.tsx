import React, { memo, useRef, useEffect, useState, useCallback, useId } from 'react';
import {
  LayoutGrid,
  Grid2x2,
  Grid3x3,
  List,
  TableProperties,
  Rows2,
  Rows3,
  Maximize2,
  ChevronDown,
} from 'lucide-react';
import { ViewLayoutMode } from '../../types';

export interface ViewLayoutOption {
  id: ViewLayoutMode;
  label: string;
  group: 'sizes' | 'layouts';
  gridMinWidth?: number;
  detailsHeight?: number;
  fixedHeight?: number;
  singleColumn?: boolean;
  gap: number;
}

export const VIEW_LAYOUT_OPTIONS: ViewLayoutOption[] = [
  {
    id: 'extra-large',
    label: 'Extra large icons',
    group: 'sizes',
    gridMinWidth: 280,
    detailsHeight: 52,
    gap: 16,
  },
  {
    id: 'large',
    label: 'Large icons',
    group: 'sizes',
    gridMinWidth: 220,
    detailsHeight: 52,
    gap: 14,
  },
  {
    id: 'medium',
    label: 'Medium icons',
    group: 'sizes',
    gridMinWidth: 180,
    detailsHeight: 52,
    gap: 14,
  },
  {
    id: 'small',
    label: 'Small icons',
    group: 'sizes',
    gridMinWidth: 116,
    detailsHeight: 34,
    gap: 10,
  },
  {
    id: 'list',
    label: 'List',
    group: 'layouts',
    gridMinWidth: 220,
    fixedHeight: 34,
    gap: 6,
  },
  {
    id: 'details',
    label: 'Details',
    group: 'layouts',
    gap: 0,
  },
  {
    id: 'tiles',
    label: 'Tiles',
    group: 'layouts',
    gridMinWidth: 256,
    fixedHeight: 74,
    gap: 10,
  },
  {
    id: 'content',
    label: 'Content',
    group: 'layouts',
    gridMinWidth: 320,
    fixedHeight: 78,
    singleColumn: true,
    gap: 8,
  },
];

export function getViewLayoutOption(mode: ViewLayoutMode): ViewLayoutOption {
  return VIEW_LAYOUT_OPTIONS.find((opt) => opt.id === mode) || VIEW_LAYOUT_OPTIONS[2];
}

function renderLayoutIcon(mode: ViewLayoutMode, size = 13) {
  switch (mode) {
    case 'extra-large':
      return <Maximize2 size={size} />;
    case 'large':
      return <Grid2x2 size={size} />;
    case 'medium':
      return <LayoutGrid size={size} />;
    case 'small':
      return <Grid3x3 size={size} />;
    case 'list':
      return <List size={size} />;
    case 'details':
      return <TableProperties size={size} />;
    case 'tiles':
      return <Rows2 size={size} />;
    case 'content':
      return <Rows3 size={size} />;
  }
}

interface ViewMenuProps {
  viewLayout: ViewLayoutMode;
  onChange: (mode: ViewLayoutMode) => void;
}

export const ViewMenu: React.FC<ViewMenuProps> = memo(({ viewLayout, onChange }) => {
  const triggerId = useId();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const openedByKeyboardRef = useRef(false);
  const lastOpenWasKeyboardRef = useRef(false);
  const pointerDownTriggerRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);

  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');
  const supportsAnchorPos =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('position-area: block-end');

  const activeOption = getViewLayoutOption(viewLayout);
  const sizeOptions = VIEW_LAYOUT_OPTIONS.filter((o) => o.group === 'sizes');
  const layoutOptions = VIEW_LAYOUT_OPTIONS.filter((o) => o.group === 'layouts');

  const positionFallbackMenu = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover || supportsAnchorPos) return;

    const rect = trigger.getBoundingClientRect();
    const menuWidth = Math.max(popover.offsetWidth || 200, 196);
    const menuHeight = popover.offsetHeight || 290;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let left = rect.right - menuWidth;
    if (left < 8) left = Math.max(8, rect.left);
    if (left + menuWidth > viewportW - 8) left = Math.max(8, viewportW - menuWidth - 8);

    let top = rect.bottom + 4;
    if (top + menuHeight > viewportH - 8 && rect.top - menuHeight - 4 >= 8) {
      top = rect.top - menuHeight - 4;
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }, [supportsAnchorPos]);

  const closeMenu = useCallback(
    (restoreFocus: boolean) => {
      const popover = popoverRef.current as any;
      if (supportsPopover && popover?.matches?.(':popover-open')) {
        popover.hidePopover();
      } else {
        setIsOpen(false);
      }
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
    },
    [supportsPopover]
  );

  // Manage popover toggle events and keyboard navigation fallback when native focusgroup is unavailable
  useEffect(() => {
    const popover = popoverRef.current;
    const group = groupRef.current;
    if (!popover || !group) return;

    const supportsFocusGroup = 'focusGroup' in HTMLElement.prototype;
    if (!supportsFocusGroup) {
      group.setAttribute('role', 'menu');
    }

    const onToggle = (ev: Event) => {
      const toggleEv = ev as ToggleEvent;
      const nowOpen = toggleEv.newState === 'open';
      setIsOpen(nowOpen);
      if (nowOpen) {
        requestAnimationFrame(() => {
          positionFallbackMenu();
          if (openedByKeyboardRef.current) {
            openedByKeyboardRef.current = false;
            lastOpenWasKeyboardRef.current = true;
            const checked =
              group.querySelector<HTMLButtonElement>('button[aria-checked="true"]') ||
              group.querySelector<HTMLButtonElement>('button');
            checked?.focus({ preventScroll: true });
          }
        });
      } else {
        openedByKeyboardRef.current = false;
        lastOpenWasKeyboardRef.current = false;
      }
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        closeMenu(true);
        return;
      }
      if (ev.key === 'Tab') {
        closeMenu(false);
        return;
      }
      if (!supportsFocusGroup && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key)) {
        const items = Array.from(group.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
        if (items.length === 0) return;
        const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        let nextIdx = 0;
        if (ev.key === 'Home') {
          nextIdx = 0;
        } else if (ev.key === 'End') {
          nextIdx = items.length - 1;
        } else if (currentIdx === -1) {
          nextIdx = ev.key === 'ArrowUp' ? items.length - 1 : 0;
        } else {
          nextIdx =
            (currentIdx + (ev.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
        }
        ev.preventDefault();
        ev.stopPropagation();
        items[nextIdx].focus({ preventScroll: true });
      }
    };

    popover.addEventListener('toggle', onToggle);
    group.addEventListener('keydown', onKeyDown, true);
    return () => {
      popover.removeEventListener('toggle', onToggle);
      group.removeEventListener('keydown', onKeyDown, true);
    };
  }, [closeMenu, positionFallbackMenu]);

  // Fallback outside click / Escape dismissal when Popover API is unavailable
  useEffect(() => {
    if (supportsPopover || !isOpen) return;
    positionFallbackMenu();

    const onDocDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [supportsPopover, isOpen, positionFallbackMenu]);

  const handleTriggerClick = () => {
    const popover = popoverRef.current as any;
    const fromPointer = pointerDownTriggerRef.current;
    pointerDownTriggerRef.current = false;
    openedByKeyboardRef.current = !fromPointer;
    lastOpenWasKeyboardRef.current = !fromPointer;

    if (supportsPopover && popover) {
      if (popover.matches(':popover-open')) {
        popover.hidePopover();
      } else {
        try {
          popover.showPopover({ source: triggerRef.current });
        } catch {
          popover.showPopover();
        }
      }
    } else {
      setIsOpen((prev) => {
        const next = !prev;
        if (next && openedByKeyboardRef.current) {
          openedByKeyboardRef.current = false;
          requestAnimationFrame(() => {
            const first =
              groupRef.current?.querySelector<HTMLButtonElement>('button[aria-checked="true"]') ||
              groupRef.current?.querySelector<HTMLButtonElement>('button');
            first?.focus({ preventScroll: true });
          });
        }
        return next;
      });
    }
  };

  const handleTriggerKeyDown = (ev: React.KeyboardEvent<HTMLButtonElement>) => {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      openedByKeyboardRef.current = true;
      const popover = popoverRef.current as any;
      if (supportsPopover && popover) {
        if (!popover.matches(':popover-open')) {
          try {
            popover.showPopover({ source: triggerRef.current });
          } catch {
            popover.showPopover();
          }
        } else {
          const first =
            groupRef.current?.querySelector<HTMLButtonElement>('button[aria-checked="true"]') ||
            groupRef.current?.querySelector<HTMLButtonElement>('button');
          first?.focus({ preventScroll: true });
        }
      } else {
        setIsOpen(true);
        requestAnimationFrame(() => {
          const first =
            groupRef.current?.querySelector<HTMLButtonElement>('button[aria-checked="true"]') ||
            groupRef.current?.querySelector<HTMLButtonElement>('button');
          first?.focus({ preventScroll: true });
        });
      }
    }
  };

  const handleSelectOption = (mode: ViewLayoutMode) => {
    const keyboardActivated = lastOpenWasKeyboardRef.current;
    lastOpenWasKeyboardRef.current = false;
    onChange(mode);
    closeMenu(keyboardActivated);
  };

  return (
    <div className="view-menu-wrapper">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className={`view-menu-trigger ${isOpen ? 'open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onPointerDown={() => {
          pointerDownTriggerRef.current = true;
        }}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        title={`View: ${activeOption.label}`}
      >
        {renderLayoutIcon(viewLayout, 13)}
        <span className="view-menu-trigger-label">{activeOption.label}</span>
        <ChevronDown size={11} className="view-menu-chevron" aria-hidden="true" />
      </button>

      <div
        ref={popoverRef}
        id={menuId}
        {...(supportsPopover ? { popover: 'auto' } : {})}
        className={`view-menu-popover ${!supportsPopover && isOpen ? 'is-fallback-open' : ''}`}
      >
        <div
          ref={groupRef}
          className="view-menu-list"
          {...({ focusgroup: 'menu nomemory' } as any)}
          aria-labelledby={triggerId}
        >
          <div role="group" aria-label="Icon sizes" className="view-menu-group">
            {sizeOptions.map((opt) => {
              const checked = opt.id === viewLayout;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={checked}
                  className="view-menu-item"
                  onPointerMove={(ev) => {
                    const hoveredBtn = document
                      .elementFromPoint(ev.clientX, ev.clientY)
                      ?.closest('button');
                    if (hoveredBtn === ev.currentTarget) {
                      ev.currentTarget.focus({ preventScroll: true });
                    }
                  }}
                  onClick={() => handleSelectOption(opt.id)}
                >
                  <span className="view-menu-item-icon" aria-hidden="true">
                    {renderLayoutIcon(opt.id, 13)}
                  </span>
                  <span className="view-menu-item-label">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <hr className="view-menu-separator" />

          <div role="group" aria-label="Layouts" className="view-menu-group">
            {layoutOptions.map((opt) => {
              const checked = opt.id === viewLayout;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={checked}
                  className="view-menu-item"
                  onPointerMove={(ev) => {
                    const hoveredBtn = document
                      .elementFromPoint(ev.clientX, ev.clientY)
                      ?.closest('button');
                    if (hoveredBtn === ev.currentTarget) {
                      ev.currentTarget.focus({ preventScroll: true });
                    }
                  }}
                  onClick={() => handleSelectOption(opt.id)}
                >
                  <span className="view-menu-item-icon" aria-hidden="true">
                    {renderLayoutIcon(opt.id, 13)}
                  </span>
                  <span className="view-menu-item-label">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});

ViewMenu.displayName = 'ViewMenu';
