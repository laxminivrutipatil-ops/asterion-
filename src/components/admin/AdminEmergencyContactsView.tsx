import { useState } from 'react';
import { Edit3, PhoneCall, Plus, Trash2, X } from 'lucide-react';
import type { AdminDashboardState } from '../../types/admin';
import type {
  EmergencyContact,
  EmergencyContactCategory,
} from '../../types/citizen';

interface AdminEmergencyContactsViewProps {
  dashboard: AdminDashboardState;
  onUpsertContact: (payload: {
    id?: string;
    category: EmergencyContactCategory;
    label: string;
    organization: string;
    phone: string;
    notes: string;
    isDemo: boolean;
  }) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
}

const CATEGORY_META: Record<
  EmergencyContactCategory,
  { title: string; subtitle: string }
> = {
  emergency_call: {
    title: 'Emergency Call Numbers',
    subtitle: 'Primary life-safety, medical ambulance, and coastal rescue hotlines',
  },
  local_relief_admin: {
    title: 'Local Relief Administration',
    subtitle: 'District disaster control rooms and municipal coordination desks',
  },
  supply_distribution: {
    title: 'Supply & Distribution Contacts',
    subtitle: 'Food, clean water, medical kits, and shelter logistics coordinators',
  },
};

export function AdminEmergencyContactsView({
  dashboard,
  onUpsertContact,
  onDeleteContact,
}: AdminEmergencyContactsViewProps) {
  const [editing, setEditing] = useState<EmergencyContact | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [category, setCategory] =
    useState<EmergencyContactCategory>('emergency_call');
  const [label, setLabel] = useState('');
  const [organization, setOrganization] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [isDemo, setIsDemo] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openAdd = (cat: EmergencyContactCategory = 'emergency_call') => {
    setEditing(null);
    setCategory(cat);
    setLabel('');
    setOrganization('');
    setPhone('');
    setNotes('');
    setIsDemo(false);
    setErrorMsg(null);
    setShowModal(true);
  };

  const openEdit = (c: EmergencyContact) => {
    setEditing(c);
    setCategory(c.category);
    setLabel(c.label);
    setOrganization(c.organization);
    setPhone(c.phone);
    setNotes(c.notes);
    setIsDemo(false); // Saving real edits promotes out of demo state by default
    setErrorMsg(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!label.trim() || !phone.trim()) {
      setErrorMsg('Contact label and phone number are required.');
      return;
    }

    setSaving(true);
    try {
      await onUpsertContact({
        id: editing?.id,
        category,
        label: label.trim(),
        organization: organization.trim() || 'Relief Agency',
        phone: phone.trim(),
        notes: notes.trim(),
        isDemo,
      });
      setShowModal(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setSaving(false);
    }
  };

  const categories: EmergencyContactCategory[] = [
    'emergency_call',
    'local_relief_admin',
    'supply_distribution',
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-sm text-[#0B1F3A]">
            Official Emergency &amp; Relief Directory
          </h2>
          <p className="text-xs text-slate-500">
            Updates sync directly to the Citizen Portal helpline drawer. Demo
            entries remain clearly labeled until replaced with verified agency
            numbers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAdd('emergency_call')}
          className="min-h-[38px] px-3.5 rounded-md bg-[#0B1F3A] hover:bg-[#132E54] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Contact</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const meta = CATEGORY_META[cat];
          const items = dashboard.emergencyContacts.filter(
            (c) => c.category === cat
          );
          return (
            <section
              key={cat}
              className="bg-white rounded-lg border border-slate-200 overflow-hidden flex flex-col"
            >
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-sm text-[#0B1F3A]">
                    {meta.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {meta.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAdd(cat)}
                  className="text-xs font-semibold text-[#0B1F3A] hover:underline shrink-0 cursor-pointer"
                >
                  + Add
                </button>
              </div>

              <div className="divide-y divide-slate-100 flex-1">
                {items.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No contacts configured in this category.
                  </div>
                ) : (
                  items.map((c) => (
                    <div key={c.id} className="p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#0B1F3A]">
                            {c.label}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {c.organization}
                          </div>
                        </div>
                        {c.isDemo && (
                          <span className="text-[10px] font-bold uppercase text-[#B45309] shrink-0">
                            Demo Data
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono font-bold text-sm text-[#0B1F3A] tabular-nums inline-flex items-center gap-1.5">
                          <PhoneCall
                            className="w-3.5 h-3.5 text-[#0D9488]"
                            aria-hidden="true"
                          />
                          {c.phone}
                        </span>

                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            aria-label={`Edit ${c.label}`}
                            className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteContact(c.id)}
                            aria-label={`Delete ${c.label}`}
                            className="p-1.5 rounded border border-slate-200 hover:bg-red-50 text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {c.notes && (
                        <p className="text-[11px] text-slate-500">{c.notes}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      {showModal && (
        <div
          className="fixed inset-0 z-[1200] bg-[#0B1F3A]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0B1F3A] text-white flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">
                {editing ? 'Update Emergency Contact' : 'Add Emergency Contact'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
              {errorMsg && (
                <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-red-900">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as EmergencyContactCategory)
                  }
                  className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white"
                >
                  <option value="emergency_call">Emergency Call</option>
                  <option value="local_relief_admin">
                    Local Relief Administration
                  </option>
                  <option value="supply_distribution">
                    Supply &amp; Distribution
                  </option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Contact Label
                </label>
                <input
                  type="text"
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g., District Disaster Helpline"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Agency / Organization
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="e.g., Coastal Disaster Management Authority"
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g., 1077 or +91-80-2222-1111"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Operational Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="24/7 dispatch, boat & ration desk..."
                  className="w-full h-9 px-3 rounded-md border border-slate-300"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDemo}
                  onChange={(e) => setIsDemo(e.target.checked)}
                  className="accent-[#0B1F3A] w-4 h-4"
                />
                <span className="text-slate-700">
                  Mark as Demo Data placeholder
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 px-4 rounded-md border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-md bg-[#0B1F3A] text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Contact'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
