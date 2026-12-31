import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import toast from 'react-hot-toast'
import { adminService } from '../../../services/admin'
import type { Role, User } from '../../../types'

const AVAILABLE_PERMISSIONS = [
  'users.view', 'users.edit', 'users.delete',
  'businesses.view', 'businesses.edit', 'businesses.suspend',
  'plans.view', 'plans.edit',
  'vcards.view', 'vcards.edit', 'vcards.delete',
  'qr.view', 'qr.edit',
  'subcards.approve', 'ecards.manage',
  'settings.view', 'settings.edit',
  'roles.manage',
]

export default function RoleListPage() {
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRole, setSelectedRole] = useState<Role | null>(null)
  const [rolePerms, setRolePerms] = useState<string[]>([])
  const [roleUsers, setRoleUsers] = useState<User[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [saving, setSaving] = useState(false)

  const loadRoles = async () => {
    setLoading(true)
    try {
      const res = await adminService.getRoles()
      setRoles(Array.isArray(res) ? res : [])
    } catch {
      toast.error('Failed to load roles')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadRoles()
  }, [])

  const inspectRole = async (role: Role) => {
    setSelectedRole(role)
    try {
      const [permsRes, usersRes] = await Promise.all([
        adminService.getRolePermissions(role.id).catch(() => ({ role_id: role.id, role_name: role.name, permissions: [] })),
        adminService.getUsers({ role: role.name, page: 1, limit: 25 }).catch(() => ({ data: [] })),
      ])
      setRolePerms(Array.isArray(permsRes?.permissions) ? permsRes.permissions : [])
      setRoleUsers(Array.isArray(usersRes?.data) ? usersRes.data : [])
    } catch {
      setRolePerms([])
      setRoleUsers([])
    }
  }

  const togglePerm = (perm: string) => {
    setRolePerms((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]))
  }

  const savePermissions = async () => {
    if (!selectedRole) return
    setSaving(true)
    try {
      await adminService.updateRolePermissions(selectedRole.id, rolePerms)
      toast.success(`Permissions saved for ${selectedRole.name}`)
      await loadRoles()
    } catch {
      toast.error('Failed to update role permissions')
    } finally {
      setSaving(false)
    }
  }

  const createRole = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    try {
      await adminService.createRole({ name: newName.trim().toUpperCase(), description: newDesc.trim() || undefined, permissions: [] })
      toast.success('Role created')
      setShowCreate(false)
      setNewName('')
      setNewDesc('')
      await loadRoles()
    } catch {
      toast.error('Failed to create role')
    }
  }

  const deleteRole = async (role: Role) => {
    try {
      await adminService.deleteRole(role.id)
      toast.success(`${role.name} deleted`)
      if (selectedRole?.id === role.id) setSelectedRole(null)
      await loadRoles()
    } catch {
      toast.error('Cannot delete built-in or assigned role')
    }
  }

  return (
    <div className="space-y-6">
      <Helmet><title>Admin Roles &amp; Permissions - MCOM VCard</title></Helmet>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-gray-900 dark:text-white">Admin Roles &amp; Permissions</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Live RBAC roles stored in PostgreSQL (`/admin/roles`).</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="px-4 py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold hover:bg-orange-600">
          + New Role
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          {loading ? (
            <div className="py-12 text-center text-xs text-gray-400">Loading roles...</div>
          ) : roles.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-500">No roles found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400 border-b border-gray-100 dark:border-gray-700 text-left">
                    <th className="py-2 px-2">Role</th>
                    <th className="py-2 px-2">Display Name</th>
                    <th className="py-2 px-2">Description</th>
                    <th className="py-2 px-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {roles.map((r) => (
                    <tr key={r.id} className="border-b border-gray-50 dark:border-gray-700/50">
                      <td className="py-2.5 px-2 font-semibold text-gray-900 dark:text-white">{r.name}</td>
                      <td className="py-2.5 px-2 text-gray-600 dark:text-gray-300">{r.display_name || r.name}</td>
                      <td className="py-2.5 px-2 text-gray-500">{r.description || '—'}</td>
                      <td className="py-2.5 px-2 flex gap-1.5">
                        <button onClick={() => void inspectRole(r)} className="px-2 py-1 rounded bg-orange-50 text-orange-600 text-xs font-semibold">Edit Permissions</button>
                        <button onClick={() => void deleteRole(r)} className="px-2 py-1 rounded bg-red-50 text-red-600 text-xs">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 space-y-4">
          {!selectedRole ? (
            <p className="text-xs text-gray-500 py-8 text-center">Select a role to view and edit its permissions and assigned users.</p>
          ) : (
            <>
              <div>
                <h2 className="text-sm font-bold text-gray-900 dark:text-white">{selectedRole.name}</h2>
                <p className="text-xs text-gray-500">{roleUsers.length} users matched</p>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
                {AVAILABLE_PERMISSIONS.map((perm) => (
                  <label key={perm} className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                    <input type="checkbox" checked={rolePerms.includes(perm)} onChange={() => togglePerm(perm)} />
                    <span className="font-mono text-xs">{perm}</span>
                  </label>
                ))}
              </div>
              <button disabled={saving} onClick={() => void savePermissions()} className="w-full py-2 rounded-lg bg-orange-500 text-white text-xs font-semibold disabled:opacity-50">
                {saving ? 'Saving...' : 'Save Permissions'}
              </button>
            </>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShowCreate(false)}>
          <form onSubmit={createRole} onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-sm p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Create Admin Role</h3>
            <input required placeholder="Role key (e.g. SUPPORT_MANAGER)" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <input placeholder="Description" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} className="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-orange-500 text-white font-semibold">Create</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
