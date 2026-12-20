/**
 * Test-only shim standing in for react-native-svg under vitest (react-native-web
 * renders to the DOM there). It maps the two SVG primitives this app uses to
 * plain SVG elements so component tests can assert path geometry and labels.
 */
import type { ReactNode } from "react";

type SvgProps = {
  width?: number | string;
  height?: number | string;
  viewBox?: string;
  fill?: string;
  children?: ReactNode;
};

export function Svg(props: SvgProps): ReactNode {
  return (
    <svg
      width={props.width}
      height={props.height}
      viewBox={props.viewBox}
      fill={props.fill}
    >
      {props.children}
    </svg>
  );
}

type PathProps = {
  d?: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  strokeLinecap?: "round" | "butt" | "square";
  strokeLinejoin?: "round" | "miter" | "bevel";
  strokeDasharray?: string | number[];
  strokeDashoffset?: number;
  opacity?: number;
};

export function Path(props: PathProps): ReactNode {
  return (
    <path
      d={props.d}
      fill={props.fill}
      stroke={props.stroke}
      strokeWidth={props.strokeWidth}
      strokeLinecap={props.strokeLinecap}
      strokeLinejoin={props.strokeLinejoin}
      strokeDasharray={
        Array.isArray(props.strokeDasharray) ? props.strokeDasharray.join(" ") : props.strokeDasharray
      }
      strokeDashoffset={props.strokeDashoffset}
      opacity={props.opacity}
    />
  );
}

export function Circle(props: { cx?: number; cy?: number; r?: number; fill?: string }): ReactNode {
  return <circle cx={props.cx} cy={props.cy} r={props.r} fill={props.fill} />;
}
