import { memo, useEffect, useRef, useState } from "react";
import type { PanelImperativeHandle } from "react-resizable-panels";
import { ResizablePanel } from "@/components/ui/resizable";
import { PanelHeader } from "../panels/panelHeader";

export const AppEdgePanel = memo(
  (props: { title: string; size: number; onResize: (size: number) => void; children: React.ReactNode }) => {
    const { title, size, onResize, children } = props;
    const ref = useRef<PanelImperativeHandle>(null);
    const [defaultSize] = useState(size);

    useEffect(() => {
      const panel = ref.current;
      if (panel && Math.abs(panel.getSize().asPercentage - size) > 0.01) {
        panel.resize(`${size}%`);
      }
    }, [size]);

    return (
      <>
        <PanelHeader title={title} />
        <ResizablePanel
          panelRef={ref}
          defaultSize={`${defaultSize}%`}
          onResize={(panelSize) => onResize(panelSize.asPercentage)}
        >
          {children}
        </ResizablePanel>
      </>
    );
  },
);
