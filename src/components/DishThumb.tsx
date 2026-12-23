import React, { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { getDishImageUrl } from '../lib/images';

interface DishThumbProps {
  imageKey?: string;
  name: string;
  category?: string;
  className?: string;
}

export const DishThumb: React.FC<DishThumbProps> = ({
  imageKey,
  name,
  category,
  className = 'w-full h-36',
}) => {
  const [failed, setFailed] = useState(false);
  const url = getDishImageUrl(imageKey);

  if (!url || failed) {
    return (
      <div
        className={`${className} rounded-xl bg-gradient-to-br from-zinc-800/80 via-zinc-900 to-zinc-950 border border-white/10 flex flex-col items-center justify-center p-3 text-center`}
      >
        <UtensilsCrossed className="w-6 h-6 text-lime-400/75 mb-1.5" />
        <span className="text-xs font-medium text-zinc-300 line-clamp-1">{category || name}</span>
      </div>
    );
  }

  return (
    <div className={`${className} rounded-xl overflow-hidden bg-zinc-900 border border-white/10`}>
      <img
        src={url}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
  );
};
