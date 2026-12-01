import { describe, expect, it } from 'vitest';
import { ADMIN7_AVATAR_ID, ADMIN_AVATAR_IDS, AVATAR_IDS, isAdminAvatar, isAvatarId } from '../../../avatars/ids';
import { isTallPhoto, photoUrlFor } from '../photos';
import { rangesFor } from '../kaiyanLook';

describe('the seventh admin avatar', () => {
  it('is an admin avatar the server accepts and the picker never offers', () => {
    expect(isAvatarId(ADMIN7_AVATAR_ID)).toBe(true);
    expect(AVATAR_IDS).toContain(ADMIN7_AVATAR_ID);
    expect(ADMIN_AVATAR_IDS).toContain(ADMIN7_AVATAR_ID);
    expect(isAdminAvatar(ADMIN7_AVATAR_ID)).toBe(true);
  });
  it('is a tall photo of its own with the usual forehead and glare ranges', () => {
    expect(isTallPhoto(ADMIN7_AVATAR_ID)).toBe(true);
    expect(photoUrlFor(ADMIN7_AVATAR_ID)).not.toBe(photoUrlFor('kaiyan'));
    expect(rangesFor(ADMIN7_AVATAR_ID)).toEqual(rangesFor('admin3'));
  });
});
