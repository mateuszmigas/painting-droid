import { memo, useEffect, useRef, useState } from "react";
import type { PanelImperativeHandle } from "react-resizable-panels";
import { ResizablePanel } from "@/components/ui/resizable";

export const AppColumn = memo(
  (props: { size: number; onResize: (size: number) => void; children: React.ReactNode }) => {
    const { size, onResize, children } = props;
    const ref = useRef<PanelImperativeHandle>(null);
    const [defaultSize] = useState(size);

    useEffect(() => {
      const panel = ref.current;
      if (panel && Math.abs(panel.getSize().asPercentage - size) > 0.01) {
        panel.resize(`${size}%`);
      }
    }, [size]);

    return (
      <ResizablePanel
        panelRef={ref}
        defaultSize={`${defaultSize}%`}
        onResize={(panelSize) => onResize(panelSize.asPercentage)}
      >
        {children}
      </ResizablePanel>
    );
  },
);
