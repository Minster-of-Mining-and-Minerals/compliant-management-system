import React from "react";
import { Shield, Activity, Settings } from "lucide-react";
import { PermissionStats as StatsType } from "../../types/permission";

interface PermissionStatsProps {
  stats: StatsType;
}

export const PermissionStats: React.FC<PermissionStatsProps> = ({ stats }) => (
  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
    {/* Total Card */}
    <div className="dark:bg-card dark:border-border bg-white border border-gray-200 rounded-lg shadow-sm">
      <div className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="dark:text-muted-foreground text-sm font-medium text-gray-600">
              Total Permissions
            </p>
            <p className="dark:text-foreground text-2xl font-bold text-gray-900">{stats.total}</p>
          </div>
          <div className="dark:bg-blue-950/60 p-3 bg-blue-50 rounded-lg">
            <Shield className="dark:text-blue-300 h-6 w-6 text-blue-600" />
          </div>
        </div>
      </div>
    </div>

    {/* Active Card */}
    <div className="dark:bg-card dark:border-border bg-white border border-gray-200 rounded-lg shadow-sm">
      <div className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="dark:text-muted-foreground text-sm font-medium text-gray-600">Active</p>
            <p className="dark:text-green-300 text-2xl font-bold text-green-600">{stats.active}</p>
          </div>
          <div className="dark:bg-green-950/60 p-3 bg-green-50 rounded-lg">
            <Activity className="dark:text-green-300 h-6 w-6 text-green-600" />
          </div>
        </div>
      </div>
    </div>

    {/* Inactive Card */}
    <div className="dark:bg-card dark:border-border bg-white border border-gray-200 rounded-lg shadow-sm">
      <div className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="dark:text-muted-foreground text-sm font-medium text-gray-600">Inactive</p>
            <p className="dark:text-red-300 text-2xl font-bold text-red-600">{stats.inactive}</p>
          </div>
          <div className="dark:bg-red-950/60 p-3 bg-red-50 rounded-lg">
            <Settings className="dark:text-red-300 h-6 w-6 text-red-600" />
          </div>
        </div>
      </div>
    </div>
  </div>
);
