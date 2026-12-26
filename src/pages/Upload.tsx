import AuthGate from '../components/admin/AuthGate'
import PhotoUploader from '../components/admin/PhotoUploader'

export default function Upload() {
  return (
    <AuthGate>
      <PhotoUploader />
    </AuthGate>
  )
}
