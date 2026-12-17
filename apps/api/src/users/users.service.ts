import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { Address } from './entities/address.entity';
import { StorageService } from '../admin/storage.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { CreateAddressDto, UpdateAddressDto } from './dto/address.dto';

export interface SafeUserProfile {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  phone: string | null;
  role: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  needsOnboarding: boolean;
  hasPassword: boolean;
  oauthProviders: string[];
  addresses: Address[];
  createdAt: Date;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Address)
    private readonly addressRepo: Repository<Address>,
    private readonly storage: StorageService,
  ) {}

  async findById(id: string): Promise<User | null> {
    return this.userRepo.findOne({ where: { id } });
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepo.findOne({
      where: { email: email.toLowerCase().trim() },
    });
  }

  async getSafeProfile(userId: string): Promise<SafeUserProfile> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: {
        oauthAccounts: true,
        addresses: true,
      },
      order: {
        addresses: { isDefault: 'DESC', createdAt: 'DESC' },
      },
    });

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
      needsOnboarding: user.needsOnboarding,
      hasPassword: Boolean(user.passwordHash),
      oauthProviders: (user.oauthAccounts || []).map((acc) => acc.provider),
      addresses: user.addresses || [],
      createdAt: user.createdAt,
    };
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<SafeUserProfile> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (dto.firstName !== undefined) user.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) user.lastName = dto.lastName.trim();
    if (dto.avatarUrl !== undefined) user.avatarUrl = dto.avatarUrl;

    if (dto.phone !== undefined && dto.phone !== user.phone) {
      user.phone = dto.phone.trim() || null;
      user.isPhoneVerified = false;
    }

    if (dto.completeOnboarding) {
      user.needsOnboarding = false;
    }

    await this.userRepo.save(user);
    return this.getSafeProfile(userId);
  }

  async setAvatar(userId: string, buffer: Buffer): Promise<SafeUserProfile> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    const url = await this.storage.save(buffer, 'avatar');
    const previous = user.avatarUrl;
    user.avatarUrl = url;
    await this.userRepo.save(user);
    if (previous) await this.storage.remove(previous);
    return this.getSafeProfile(userId);
  }

  async removeAvatar(userId: string): Promise<SafeUserProfile> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    const previous = user.avatarUrl;
    user.avatarUrl = null;
    await this.userRepo.save(user);
    if (previous) await this.storage.remove(previous);
    return this.getSafeProfile(userId);
  }

  async getAddresses(userId: string): Promise<Address[]> {
    return this.addressRepo.find({
      where: { userId },
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  }

  async createAddress(userId: string, dto: CreateAddressDto): Promise<Address> {
    if (dto.isDefault) {
      await this.addressRepo.update({ userId }, { isDefault: false });
    }

    const existingCount = await this.addressRepo.count({ where: { userId } });
    const address = this.addressRepo.create({
      ...dto,
      isDefault: dto.isDefault ?? existingCount === 0,
      userId,
    });

    return this.addressRepo.save(address);
  }

  async updateAddress(
    userId: string,
    addressId: string,
    dto: UpdateAddressDto,
  ): Promise<Address> {
    const address = await this.addressRepo.findOne({
      where: { id: addressId, userId },
    });

    if (!address) {
      throw new NotFoundException('Dirección no encontrada');
    }

    if (dto.isDefault) {
      await this.addressRepo.update({ userId }, { isDefault: false });
    }

    Object.assign(address, dto);
    return this.addressRepo.save(address);
  }

  async deleteAddress(userId: string, addressId: string): Promise<void> {
    const result = await this.addressRepo.delete({ id: addressId, userId });
    if (!result.affected) {
      throw new NotFoundException('Dirección no encontrada');
    }
  }
}
