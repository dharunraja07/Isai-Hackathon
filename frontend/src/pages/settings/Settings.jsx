import { Languages, Shield, UserCheck } from 'lucide-react';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import { KOTTRAVAI_LOGO } from '../../utils/productImages';

export default function Settings() {
  const { user } = useAuth();

  return (
    <MainLayout title="Settings">
      <div className="space-y-5 max-w-4xl">
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4">
          <img
            src={KOTTRAVAI_LOGO}
            alt="Kottravai logo"
            className="w-16 h-16 rounded-2xl object-contain bg-white p-2 border border-[#E3D8C8]"
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8B4513]">
              Cluster Identity
            </p>
            <h2 className="text-xl font-bold text-[#292524]">
              Kottravai — Revival of Heritage
            </h2>
            <p className="text-sm text-[#78716C] mt-0.5">
              Mathalampaarai &amp; Tenkasi Artisan Cluster • Sustainable Coconut Shell, Bamboo &amp;
              Heritage Crafts
            </p>
          </div>
        </div>

        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#292524]">
            <UserCheck className="w-4 h-4 text-[#8B4513]" />
            Signed-in Account
          </div>
          <div className="text-sm space-y-1.5">
            <p className="text-[#78716C]">
              Name: <span className="font-medium text-[#292524]">{user?.name}</span>
            </p>
            <p className="text-[#78716C]">
              Email: <span className="font-medium text-[#292524]">{user?.email}</span>
            </p>
            {user?.phone && (
              <p className="text-[#78716C]">
                Mobile: <span className="font-medium text-[#292524]">{user.phone}</span>
              </p>
            )}
            {user?.address && (
              <p className="text-[#78716C]">
                Address: <span className="font-medium text-[#292524]">{user.address}</span>
              </p>
            )}
            <p className="text-[#78716C]">
              Role:{' '}
              <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#8B4513]/15 text-[#8B4513]">
                {user?.role}
              </span>
            </p>
          </div>
        </div>

        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#292524]">
              <Languages className="w-4 h-4 text-[#8B4513]" />
              Language Preference
            </div>
            <p className="text-xs text-[#78716C]">
              Switch the interface language across all ArtisanERP pages.
            </p>
          </div>
          <LanguageSwitcher />
        </div>

        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#292524]">
            <Shield className="w-4 h-4 text-[#8B4513]" />
            Demonstration Dataset Notice
          </div>
          <p className="mt-2 text-xs text-[#78716C] leading-relaxed">
            Product names, descriptions, photographs, and listed prices are sourced from Kottravai&apos;s
            official public storefront. Order volumes, raw material stock levels, attendance logs,
            and artisan wage payouts shown in this ERP are clearly labelled demonstration records.
          </p>
        </div>
      </div>
    </MainLayout>
  );
}
