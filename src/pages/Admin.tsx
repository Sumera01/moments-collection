import AuthGate from '../components/admin/AuthGate'
import PhotoManager from '../components/admin/PhotoManager'

export default function Admin() {
  return (
    <AuthGate>
      <PhotoManager />
    </AuthGate>
  )
}
