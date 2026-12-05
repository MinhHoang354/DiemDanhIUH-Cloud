export default function FaceDataSection({
    subject,
    faceData,
    loading = false,
    deleting,
    onDelete,
}) {
    const imageCount = faceData?.imageCount ?? 0;

    let status = 'Chưa có dữ liệu khuôn mặt';
    if (loading) status = 'Đang tải...';
    else if (faceData?.isTrained) status = 'Đã có dữ liệu khuôn mặt';
    else if (imageCount > 0) status = `Đang thu thập dữ liệu khuôn mặt – ${imageCount}/50 ảnh`;

    return (
        <section className="face-data-section">
            <div className="face-data-section__header">
                <div>
                    <h4>Dữ liệu khuôn mặt</h4>
                    <span className={`face-data-status ${faceData?.isTrained ? 'trained' : ''}`}>
                        {status}
                    </span>
                </div>
                <button
                    type="button"
                    className="ap-btn face-data-delete"
                    disabled={loading || deleting || (!faceData?.isTrained && imageCount === 0)}
                    onClick={onDelete}
                >
                    {deleting ? 'Đang xóa...' : 'Xóa dữ liệu khuôn mặt'}
                </button>
            </div>

            <p className="face-data-note">
                Xóa dữ liệu khuôn mặt không xóa tài khoản, thông tin cá nhân hoặc lịch sử điểm danh của {subject?.fullName}.
            </p>
        </section>
    );
}
