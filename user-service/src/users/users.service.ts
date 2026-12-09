import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { hashPassword } from '../common/crypto/password.util.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { User } from './entities/user.entity.js';
import { UserRole } from './enums/user-role.enum.js';

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly users: User[] = [];
  private nextId = 1;

  async onModuleInit(): Promise<void> {
    await this.seedAdmin();
  }

  async findAll(): Promise<UserResponseDto[]> {
    return this.users.map((user) => this.toResponse(user));
  }

  async findOne(id: number): Promise<UserResponseDto> {
    return this.toResponse(this.findEntityOrFail(id));
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const normalized = normalizeEmail(email);
    return this.users.find((user) => user.email === normalized);
  }

  async create(createUserDto: CreateUserDto): Promise<UserResponseDto> {
    const email = normalizeEmail(createUserDto.email);
    const existing = this.users.find((user) => user.email === email);
    if (existing) {
      throw new ConflictException('Email sudah terdaftar');
    }

    const user: User = {
      id: this.nextId++,
      name: createUserDto.name,
      email,
      password: await hashPassword(createUserDto.password),
      role: createUserDto.role ?? UserRole.USER,
      createdAt: new Date(),
    };

    this.users.push(user);
    return this.toResponse(user);
  }

  async update(
    id: number,
    updateUserDto: UpdateUserDto,
  ): Promise<UserResponseDto> {
    const index = this.findIndexOrFail(id);
    const current = this.users[index];

    if (updateUserDto.email !== undefined) {
      const email = normalizeEmail(updateUserDto.email);
      const emailOwner = this.users.find(
        (user) => user.email === email && user.id !== id,
      );
      if (emailOwner) {
        throw new ConflictException('Email sudah terdaftar');
      }
    }

    const updated: User = {
      ...current,
      ...(updateUserDto.name !== undefined
        ? { name: updateUserDto.name }
        : {}),
      ...(updateUserDto.email !== undefined
        ? { email: normalizeEmail(updateUserDto.email) }
        : {}),
      ...(updateUserDto.role !== undefined
        ? { role: updateUserDto.role }
        : {}),
      ...(updateUserDto.password !== undefined
        ? { password: await hashPassword(updateUserDto.password) }
        : {}),
    };

    this.users[index] = updated;
    return this.toResponse(updated);
  }

  async remove(id: number): Promise<void> {
    const index = this.findIndexOrFail(id);
    this.users.splice(index, 1);
  }

  toResponse(user: User): UserResponseDto {
    return plainToInstance(UserResponseDto, user, {
      excludeExtraneousValues: true,
    });
  }

  private findIndexOrFail(id: number): number {
    const index = this.users.findIndex((user) => user.id === id);
    if (index === -1) {
      throw new NotFoundException(`User dengan ID ${id} tidak ditemukan`);
    }
    return index;
  }

  private findEntityOrFail(id: number): User {
    return this.users[this.findIndexOrFail(id)];
  }

  private async seedAdmin(): Promise<void> {
    if (this.users.length > 0) {
      return;
    }

    this.users.push({
      id: this.nextId++,
      name: 'Administrator',
      email: 'admin@example.com',
      password: await hashPassword('admin12345'),
      role: UserRole.ADMIN,
      createdAt: new Date(),
    });
  }
}
