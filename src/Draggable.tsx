import { useRef, useState } from 'react';

import { Holder } from 'holders';

import { useUnmountHandler } from './hooks.js';
import { reactive } from './reactivity.js';
import { omit } from './util.js';

export type DraggableProps = React.HTMLAttributes<HTMLDivElement> & {
    xValue?: Holder<number>,
    yValue?: Holder<number>,
    /** Amount by which to change xValue for each pixel the mouse moves horizontally (default 1) */
    xPerPixel?: number | (() => number),
    /** Amount by which to change yValue for each pixel the mouse moves vertically (default 1) */
    yPerPixel?: number | (() => number),
    
    /** If provided, xValue / yValue are not modified until this function returns true. */
    hasMovedEnough?(deltaX: number, deltaY: number): boolean,
    /** Called after the left mouse button is clicked */
    onDragButtonDown?(event: React.PointerEvent<HTMLDivElement>): void,
    /** Called when dragging stops (and the mouse pointer moved enough to detect that dragging 
     *  started), either because the left mouse button is released or the user pressed Escape 
     *  or mouse capture was lost. */
    onStopDrag?(event?: PointerEvent|KeyboardEvent): void,
    /** Called when dragging starts (and the mouse pointer moved enough to detect that dragging 
     *  started). */
    onStartDrag?(): void;
    /** Called when the left mouse button is released without sufficient movement to initiate a drag. */
    onClick?(event: PointerEvent): void;
};

/** An unstyled div that can be clicked and dragged to change an "X" or "Y" value,
 *  e.g. representing a priority on PrioritiesDiagram, or the size of a modal.
 * 
 *  Draggable does not know or care about the meaning of the x and y values it changes.
 *  One example usage can be found in `SplitPane`, where it is used to alter the size
 *  of a different element.
 *  
 *  Typically one should set a cursor, e.g. with `style={{ cursor: 'col-resize' }}`,
 *  and also `tabIndex={0}` so that the drag handle can get the keyboard focus, 
 *  which allows the escape key to cancel the drag by setting the x/y value back to
 *  what it was when the drag started.
 */
export const Draggable = reactive(function Draggable(p: DraggableProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [dragState] = useState({
        movedEnough: false,
        initialX: Number.NaN, // clientX
        initialY: Number.NaN, // clientY
        initialXValue: 0,
        initialYValue: 0,
        stopDragging: (event?: PointerEvent|KeyboardEvent) => { },
    });

    useUnmountHandler(() => dragState.stopDragging());

    return (
        <div ref={ref} 
            {...omit(p, 
                'xValue', 'yValue', 'xPerPixel', 'yPerPixel', 
                'onStopDrag', 'onStartDrag', 'onDragButtonDown', 'hasMovedEnough', 'onClick')}
            onPointerDown={(p.xValue || p.yValue) && onPointerDown}
        />);

    function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
        p.onPointerDown?.(event);
        
        if (event.button === 0) { // Left button
            // prevent regular HTML drag & drop (draggable={false} doesn't work 🤷‍♂️)
            event.preventDefault();
            // Manually focus so we capture the escape key (preventDefault blocks focus)
            ref.current!.focus();

            dragState.initialX = event.clientX;
            dragState.initialY = event.clientY;
            dragState.initialXValue = p.xValue?.get() ?? 0;
            dragState.initialYValue = p.yValue?.get() ?? 0;
            dragState.movedEnough = false;
            dragState.stopDragging = stopDragging;

            ref.current!.setPointerCapture(event.pointerId);

            document.addEventListener('lostpointercapture', stopDragging);
            document.addEventListener('pointermove', onMouseMoveDuringDrag);
            ref.current!.addEventListener('keydown', onKeyDownDuringDrag);

            p.onDragButtonDown?.(event);
        }

        function stopDragging(event?: PointerEvent|KeyboardEvent) {
            document.removeEventListener('lostpointercapture', stopDragging);
            document.removeEventListener('pointermove', onMouseMoveDuringDrag);
            ref.current?.removeEventListener('keydown', onKeyDownDuringDrag);

            if (dragState.movedEnough) {
                p.onStopDrag?.(event);
            } else if (event?.type === 'lostpointercapture') {
                p.onClick?.(event as PointerEvent);
            }
        }

        function onKeyDownDuringDrag(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                event.stopPropagation(); // prevent Modal from closing (if any)
                dragState.stopDragging(event);
    
                // Restore value(s) to what they were when the drag started
                p.xValue?.set(dragState.initialXValue);
                p.yValue?.set(dragState.initialYValue);
            }
        }
    }

    async function onMouseMoveDuringDrag(event: PointerEvent) {
        let deltaX = event.clientX - dragState.initialX;
        let deltaY = event.clientY - dragState.initialY;

        if (dragState.movedEnough || !p.hasMovedEnough || p.hasMovedEnough(deltaX, deltaY)) {
            if (!dragState.movedEnough) {
                dragState.movedEnough = true;
                p.onStartDrag?.();
            }
            let newX = dragState.initialXValue + deltaX * (get(p.xPerPixel) ?? 1);
            let newY = dragState.initialYValue + deltaY * (get(p.yPerPixel) ?? 1);
            p.xValue?.set(newX);
            p.yValue?.set(newY);
        }
    }
});

function get(x: number | undefined | (() => number)): number | undefined {
    return typeof x === 'function' ? x() : x;
}
