import { fireEvent, render, screen } from '@testing-library/react';
import FaceDataSection from './FaceDataSection';


test('shows trained state and enables face deletion when images exist', () => {
    const onDelete = jest.fn();
    render(
        <FaceDataSection
            subject={{ id: 2, fullName: 'Nguyễn Văn B' }}
            faceData={{ isTrained: true, imageCount: 50, alerts: [] }}
            deleting={false}
            onDelete={onDelete}
        />
    );

    expect(screen.getByText('Đã có dữ liệu khuôn mặt')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa dữ liệu khuôn mặt' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
});


test('does not render duplicate alerts for a subject with no saved face data', () => {
    render(
        <FaceDataSection
            subject={{ id: 2, fullName: 'Nguyễn Văn B' }}
            faceData={{
                isTrained: false,
                imageCount: 0,
                alerts: [{
                    id: 9,
                    status: 'OPEN',
                    ownerSubjectId: 1,
                    ownerFullName: 'Nguyễn Văn A',
                    ownerStudentCode: 'SV001',
                    lastDetectedAt: '2026-09-29T01:00:00',
                }],
            }}
            deleting={false}
            onDelete={() => {}}
        />
    );

    expect(screen.getByText('Chưa có dữ liệu khuôn mặt')).toBeInTheDocument();
    expect(screen.queryByText(/Nguyễn Văn A/)).not.toBeInTheDocument();
    expect(screen.queryByText('Phát hiện khuôn mặt trùng')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xóa dữ liệu khuôn mặt' })).toBeDisabled();
});
