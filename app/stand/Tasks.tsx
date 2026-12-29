import { Reaction, Target } from './Reaction';
import { Ring, Place } from './Motor';
import { Slider, Follow } from './Settings';
import { Product, Cart } from './Catalog';
import type { CaptureTrace } from './trace';

export const titles = [
  'Reaction Test',
  'Target Hunt',
  'Trace the Circle',
  'Place the Shapes',
  'Set the Slider',
  'Follow the Star',
  'Find the Item',
  'Update the Cart',
];

const components = [Reaction, Target, Ring, Place, Slider, Follow, Product, Cart];

interface TasksProps {
  index: number;
  complete: (detail: string) => void;
  capture?: CaptureTrace;
}

export default function Tasks({ index, complete, capture }: TasksProps) {
  const Component = components[index];
  if (!Component) return null;
  return <Component complete={complete} capture={capture} />;
}
