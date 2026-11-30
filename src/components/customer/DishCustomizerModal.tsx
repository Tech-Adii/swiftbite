"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Flame, Minus, Plus, X } from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { formatINR } from "@/lib/format";
import { calculateUnitPricePaise } from "@/lib/pricing";
import type { MenuItem, SelectedModifier } from "@/lib/types";

export function DishCustomizerModal({
  item,
  onClose,
  onConfirm,
}: {
  item: MenuItem;
  onClose: () => void;
  onConfirm: (payload: {
    selectedModifiers: SelectedModifier[];
    quantity: number;
    notes: string;
    unitPricePaise: number;
  }) => void;
}) {
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedModifier[]>>(() => {
    const init: Record<string, SelectedModifier[]> = {};
    for (const grp of item.modifierGroups) {
      if (grp.required && grp.options.length > 0) {
        const first = grp.options[0];
        init[grp.id] = [
          {
            groupId: grp.id,
            groupTitle: grp.title,
            optionId: first.id,
            optionName: first.name,
            pricePaise: first.pricePaise,
          },
        ];
      } else {
        init[grp.id] = [];
      }
    }
    return init;
  });

  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");

  const selectedModifiers = useMemo(() => Object.values(selectedMap).flat(), [selectedMap]);
  const unitPricePaise = useMemo(
    () => calculateUnitPricePaise(item.pricePaise, selectedModifiers),
    [item.pricePaise, selectedModifiers]
  );

  const handleToggleOption = (
    groupId: string,
    groupTitle: string,
    maxSelect: number,
    opt: { id: string; name: string; pricePaise: number }
  ) => {
    setSelectedMap((prev) => {
      const current = prev[groupId] || [];
      const exists = current.some((m) => m.optionId === opt.id);

      if (maxSelect === 1) {
        return {
          ...prev,
          [groupId]: [
            {
              groupId,
              groupTitle,
              optionId: opt.id,
              optionName: opt.name,
              pricePaise: opt.pricePaise,
            },
          ],
        };
      }

      if (exists) {
        return {
          ...prev,
          [groupId]: current.filter((m) => m.optionId !== opt.id),
        };
      }

      if (current.length >= maxSelect) return prev;
      return {
        ...prev,
        [groupId]: [
          ...current,
          {
            groupId,
            groupTitle,
            optionId: opt.id,
            optionName: opt.name,
            pricePaise: opt.pricePaise,
          },
        ],
      };
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 30, opacity: 0, scale: 0.96 }}
        transition={{ type: "spring", stiffness: 380, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:border dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <img
              src={item.imageUrl}
              alt={item.name}
              className="h-14 w-14 rounded-2xl object-cover shadow-xs"
            />
            <div>
              <div className="flex items-center gap-2">
                <DietaryBadge tag={item.dietaryTag} />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{item.name}</h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Base {formatINR(item.pricePaise)} • {item.calories} kcal • ~{item.prepMins} mins
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.description}</p>

          {item.modifierGroups.map((grp) => {
            const chosen = selectedMap[grp.id] || [];
            return (
              <div key={grp.id} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{grp.title}</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {grp.required ? "Required • Select 1" : `Optional • Up to ${grp.maxSelect}`}
                    </p>
                  </div>
                  {grp.required ? (
                    <span className="rounded-full bg-[#FFF1ED] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#FF5A36] dark:bg-[#2a1714]">
                      Required
                    </span>
                  ) : null}
                </div>

                <div className="space-y-2">
                  {grp.options.map((opt) => {
                    const isChecked = chosen.some((c) => c.optionId === opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition ${
                          isChecked
                            ? "border-[#FF5A36] bg-[#FFF1ED]/60 font-bold text-slate-900 dark:bg-[#2a1714] dark:text-white"
                            : "border-slate-100 text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type={grp.maxSelect === 1 ? "radio" : "checkbox"}
                            name={grp.id}
                            checked={isChecked}
                            onChange={() => handleToggleOption(grp.id, grp.title, grp.maxSelect, opt)}
                            className="h-4 w-4 accent-[#FF5A36]"
                          />
                          <span>{opt.name}</span>
                        </div>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {opt.pricePaise > 0 ? `+${formatINR(opt.pricePaise)}` : "Included"}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              Kitchen Instructions (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Less oil, extra crispy, pack chutney separately..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/80">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[20px] text-center font-mono text-sm font-bold text-slate-900 dark:text-white">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(20, q + 1))}
              className="rounded p-1 text-[#FF5A36] hover:bg-[#FFF1ED] dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() =>
              onConfirm({
                selectedModifiers,
                quantity,
                notes,
                unitPricePaise,
              })
            }
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#FF5A36] px-5 py-3 text-sm font-extrabold text-white shadow-md shadow-[#FF5A36]/25 hover:bg-[#E64827]"
          >
            <Flame className="h-4 w-4" />
            <span>Add Item — {formatINR(unitPricePaise * quantity)}</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}
