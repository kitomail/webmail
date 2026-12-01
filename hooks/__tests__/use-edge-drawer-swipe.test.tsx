import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useEdgeDrawer } from '../use-edge-drawer';

// kitomail: a swipe towards the start edge closes the drawer.
function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useEdgeDrawer({ open, onClose });
  return (
    <div ref={ref} data-testid="drawer">
      <button type="button">Posteingang</button>
    </div>
  );
}

function swipe(el: Element, fromX: number, toX: number, dy = 0) {
  fireEvent.touchStart(el, { touches: [{ clientX: fromX, clientY: 100 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: (fromX + toX) / 2, clientY: 100 + dy / 2 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: toX, clientY: 100 + dy }] });
  fireEvent.touchEnd(el);
}

describe('useEdgeDrawer swipe', () => {
  it('closes on a long swipe to the left', () => {
    const onClose = vi.fn();
    const { getByTestId } = render(<Drawer open onClose={onClose} />);
    swipe(getByTestId('drawer'), 250, 120);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('snaps back on a short swipe', () => {
    const onClose = vi.fn();
    const { getByTestId } = render(<Drawer open onClose={onClose} />);
    const el = getByTestId('drawer') as HTMLElement;
    swipe(el, 250, 225);
    expect(onClose).not.toHaveBeenCalled();
    expect(el.style.transform).toBe('');
  });

  it('ignores a swipe to the right and a vertical scroll', () => {
    const onClose = vi.fn();
    const { getByTestId } = render(<Drawer open onClose={onClose} />);
    swipe(getByTestId('drawer'), 100, 260);
    swipe(getByTestId('drawer'), 200, 150, 200);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does nothing while closed', () => {
    const onClose = vi.fn();
    const { getByTestId } = render(<Drawer open={false} onClose={onClose} />);
    swipe(getByTestId('drawer'), 250, 50);
    expect(onClose).not.toHaveBeenCalled();
  });
});
