package com.hobbyvio.hobbyviobackend.repository;

import com.hobbyvio.hobbyviobackend.entity.Hobby;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HobbyRepository extends JpaRepository<Hobby, Integer> {
}